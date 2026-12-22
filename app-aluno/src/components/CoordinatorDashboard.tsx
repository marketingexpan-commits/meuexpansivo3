import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAcademicData } from '../hooks/useAcademicData';
import { db, storage } from '../firebaseConfig';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { UnitContact, SchoolUnit, UNIT_LABELS, SHIFT_LABELS, CoordinationSegment, Subject, SUBJECT_LABELS, SUBJECT_SHORT_LABELS, SchoolClass, SchoolShift, AttendanceRecord, AttendanceStatus, Occurrence, OccurrenceCategory, OCCURRENCE_TEMPLATES, Student, Teacher, Ticket, SchoolMessage, MessageRecipient, CalendarEvent, ClassSchedule, PedagogicalAttendance, BimesterData, GradeEntry, PhotographerDemand, Announcement, AnnouncementRecipient, AppNotification } from '../types';
import { SCHOOL_CLASSES_LIST, SCHOOL_SHIFTS_LIST, CURRICULUM_MATRIX, getCurriculumSubjects, calculateBimesterMedia, calculateFinalData, SCHOOL_CLASSES_OPTIONS, ACADEMIC_GRADES } from '../constants';
import { calculateAttendancePercentage, calculateAnnualAttendancePercentage, calculateGeneralFrequency, calculateTaughtClasses, calculateBimesterGeneralFrequency } from '../utils/frequency';
import { getDynamicBimester, isClassScheduled, normalizeClass, normalizeShift, parseGradeLevel, safeParseDate, calculateSchoolDays, getSubjectDurationForDay, normalizeUnit, resolveGradeId } from '../utils/academicUtils';
import { Button } from './Button';
import { SchoolLogo } from './SchoolLogo';
import { SchoolCalendar } from './SchoolCalendar';
import { AttachmentViewer } from './AttachmentViewer';
import { TextExpander } from './TextExpander';
import { generateSchoolCalendar } from '../utils/calendarGenerator';
import { CoordinatorAttendanceReport } from './CoordinatorAttendanceReport';
import {
    AlertCircle,
    X,
    Search,
    Plus,
    Clock,
    ChevronRight,
    ClipboardList,
    User,
    Check,
    CheckCircle2,
    Trash2,
    Filter,
    Calendar as CalendarIcon,
    Printer,
    Loader2,
    MessageSquare,
    Reply,
    CheckCircle,
    ChevronDown,
    ChevronUp,
    Bell,
    Megaphone,
    Save,
    Edit,
    Users,
    HeartHandshake,
    LogOut,
    Package,
    Camera,
    AlertTriangle,
    ArrowLeft,
    BookCheck,
    Bold as BoldIcon,
    Italic as ItalicIcon,
    List as ListIcon,
    ListOrdered as ListOrderedIcon,
    Smile as SmileIcon,
    Undo as UndoIcon,
    Redo as RedoIcon,
    FileSpreadsheet,
    TableProperties,
    Award,
    TrendingUp
} from 'lucide-react';

// Tiptap Imports
import { useEditor, EditorContent } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { Link } from '@tiptap/extension-link';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { ListItem } from '@tiptap/extension-list-item';
import { BulletList } from '@tiptap/extension-bullet-list';
import { OrderedList } from '@tiptap/extension-ordered-list';
import { CoordinatorStudentReportModal } from './CoordinatorStudentReportModal';
import { EarlyChildhoodReport } from '../types';

// --- SUB-COMPONENT: EDITOR TOOLBAR ---
const MenuBar = ({ editor }: { editor: any }) => {
    if (!editor) {
        return null;
    }

    const insertEmoji = (type: 'smile' | 'dot', color: 'orange' | 'navy') => {
        const hex = color === 'orange' ? '#ea580c' : '#1e3a8a';
        const content = type === 'smile' ? '☺ ' : '● ';
        editor.chain()
            .focus()
            .insertContent(`<span style="color: ${hex}">${content}</span>`)
            .run();
    };

    return (
        <div className="flex flex-wrap gap-1 p-2 bg-slate-50 border-b border-slate-200 sticky top-0 z-10 rounded-t-xl">
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`p-1.5 rounded hover:bg-slate-200 transition-colors ${editor.isActive('bold') ? 'bg-slate-200 text-blue-900 shadow-inner' : 'text-slate-600'}`}
                title="Negrito"
            >
                <BoldIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`p-1.5 rounded hover:bg-slate-200 transition-colors ${editor.isActive('italic') ? 'bg-slate-200 text-blue-900 shadow-inner' : 'text-slate-600'}`}
                title="Itálico"
            >
                <ItalicIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={`p-1.5 rounded hover:bg-slate-200 transition-colors ${editor.isActive('underline') ? 'bg-slate-200 text-blue-900 shadow-inner' : 'text-slate-600'}`}
                title="Sublinhado"
            >
                <span className="font-bold underline text-xs px-0.5">U</span>
            </button>

            <div className="w-px h-5 bg-slate-200 mx-1 my-auto"></div>

            <button
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={`p-1.5 rounded hover:bg-slate-200 transition-colors ${editor.isActive('bulletList') ? 'bg-slate-200 text-blue-900 shadow-inner' : 'text-slate-600'}`}
                title="Lista com marcadores"
            >
                <ListIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={`p-1.5 rounded hover:bg-slate-200 transition-colors ${editor.isActive('orderedList') ? 'bg-slate-200 text-blue-900 shadow-inner' : 'text-slate-600'}`}
                title="Lista numerada"
            >
                <ListOrderedIcon className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-1 my-auto"></div>

            {/* GRUPO AZUL MARINHO */}
            <button
                type="button"
                onClick={() => insertEmoji('smile', 'navy')}
                className="p-1.5 rounded hover:bg-slate-200 transition-colors text-[#1e3a8a]"
                title="Rostinho Azul Marinho"
            >
                <SmileIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => insertEmoji('dot', 'navy')}
                className="p-1.5 rounded hover:bg-slate-200 transition-colors"
                title="Ponto Azul Marinho"
            >
                <span className="w-3 h-3 rounded-full bg-[#1e3a8a] block mx-0.5"></span>
            </button>

            {/* GRUPO LARANJA */}
            <button
                type="button"
                onClick={() => insertEmoji('smile', 'orange')}
                className="p-1.5 rounded hover:bg-slate-200 transition-colors text-[#ea580c]"
                title="Rostinho Laranja"
            >
                <SmileIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => insertEmoji('dot', 'orange')}
                className="p-1.5 rounded hover:bg-slate-200 transition-colors"
                title="Ponto Laranja"
            >
                <span className="w-3 h-3 rounded-full bg-[#ea580c] block mx-0.5"></span>
            </button>

            <div className="flex-1"></div>

            <button
                type="button"
                onClick={() => editor.chain().focus().undo().run()}
                className="p-1.5 rounded hover:bg-slate-200 text-slate-400"
                title="Desfazer"
            >
                <UndoIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().redo().run()}
                className="p-1.5 rounded hover:bg-slate-200 text-slate-400"
                title="Refazer"
            >
                <RedoIcon className="w-4 h-4" />
            </button>
        </div>
    );
};

import { Input } from './Input';
import { useLostAndFound } from '../hooks/useLostAndFound';
import { CoordinatorAgendaReport } from './CoordinatorAgendaReport';

import { Dialog } from './Dialog';

import { getAttendanceBreakdown } from '../utils/attendanceUtils'; // Import helper
import { ScheduleTimeline } from './ScheduleTimeline';
import { CoordinatorGradeReport } from './CoordinatorGradeReport';
import { CoordinatorGradeEntry, CoordinatorQuickGradeEditModal } from './CoordinatorGradeEntry';
import { CoordinatorAbsenceReport } from './CoordinatorAbsenceReport';
import { CoordinatorDailyAbsenceReport, DailyAbsentStudent } from './CoordinatorDailyAbsenceReport';
import { getSubjectShortLabel } from '../utils/subjectUtils';




// --- SUB-COMPONENT: ANNOUNCEMENTS (COORDINATOR) ---
const CoordinatorAnnouncementsView: React.FC<{
    coordinator: UnitContact;
    announcements: Announcement[];
    unitContacts: UnitContact[]; // NEW
    onCreateNotification?: (title: string, message: string, studentId?: string, teacherId?: string, coordinatorId?: string) => Promise<void>;
}> = ({ coordinator, announcements, unitContacts, onCreateNotification }) => {
    const { grades: academicGrades, segments: academicSegments } = useAcademicData();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);

    // Form State
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [recipient, setRecipient] = useState<AnnouncementRecipient>(AnnouncementRecipient.ALL);
    const [targetUnit, setTargetUnit] = useState<SchoolUnit | 'all'>(coordinator.unit as SchoolUnit);
    const [targetSegment, setTargetSegment] = useState<string>('');
    const [targetGrade, setTargetGrade] = useState<string>('');
    const [targetClass, setTargetClass] = useState<SchoolClass | ''>('');
    const [targetShift, setTargetShift] = useState<SchoolShift | ''>('');



    const [file, setFile] = useState<File | null>(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [removedExistingAttachment, setRemovedExistingAttachment] = useState(false);

    const isGeneral = coordinator.unit === 'all' || coordinator.role === 'admin_geral' || coordinator.role === 'GENERAL_COORDINATOR';
    const isViewingOnly = !!(editingAnnouncement && !isGeneral && editingAnnouncement.authorId !== coordinator.id);

    const editor = useEditor({
        extensions: [
            StarterKit,
            Underline,
            TextStyle,
            Color,
            ListItem,
            BulletList.configure({
                HTMLAttributes: {
                    class: 'list-disc ml-4',
                },
            }),
            OrderedList.configure({
                HTMLAttributes: {
                    class: 'list-decimal ml-4',
                },
            }),
            Link.configure({
                openOnClick: false,
            }),
        ],
        content: '',
        onUpdate: ({ editor }) => {
            setContent(editor.getHTML());
        },
    });

    const resetForm = () => {
        setTitle('');
        setContent('');
        if (editor) editor.commands.setContent('');
        setRecipient(AnnouncementRecipient.ALL);
        setTargetUnit(coordinator.unit as SchoolUnit);
        setTargetSegment('');
        setTargetGrade('');
        setTargetClass('');
        setTargetShift('');
        setFile(null);
        setEditingAnnouncement(null);
        setUploadProgress(0);
        setRemovedExistingAttachment(false);
    };

    const handleEdit = (ann: Announcement) => {
        setEditingAnnouncement(ann);
        setTitle(ann.title);
        setContent(ann.content);
        if (editor) editor.commands.setContent(ann.content);
        setRecipient(ann.recipient);
        setTargetUnit(ann.unit as SchoolUnit);
        setTargetSegment(ann.target.segmentId || '');
        setTargetGrade(ann.target.gradeId || '');
        setTargetClass(ann.target.class || '');
        setTargetShift(ann.target.shift || '');
        setRemovedExistingAttachment(false);
        setIsModalOpen(true);
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm("Deseja excluir este comunicado permanentemente?")) return;
        try {
            await db.collection('announcements').doc(id).delete();
            alert("Comunicado excluído com sucesso!");
        } catch (error) {
            console.error("Erro ao excluir comunicado:", error);
            alert("Erro ao excluir comunicado.");
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !content.trim()) return alert("Preencha o título e o conteúdo.");

        setIsSaving(true);
        try {
            let attachmentUrl = (editingAnnouncement?.attachmentUrl && !removedExistingAttachment) ? editingAnnouncement.attachmentUrl : null;
            let attachmentName = (editingAnnouncement?.attachmentName && !removedExistingAttachment) ? editingAnnouncement.attachmentName : null;

            if (file) {
                const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
                if (!allowedTypes.includes(file.type)) {
                    setIsSaving(false);
                    return alert("Formato de arquivo inválido. Por favor, anexe apenas arquivos PDF, ou imagens JPEG/PNG.");
                }

                if (file.size > 5 * 1024 * 1024) {
                    setIsSaving(false);
                    return alert("O arquivo excede o limite de 5 MB. Por favor, escolha um arquivo menor.");
                }

                const storageRef = ref(storage, `announcements/${Date.now()}_${file.name}`);
                const uploadTask = uploadBytesResumable(storageRef, file);

                await new Promise((resolve, reject) => {
                    uploadTask.on('state_changed',
                        (snapshot) => setUploadProgress((snapshot.bytesTransferred / snapshot.totalBytes) * 100),
                        (error) => reject(error),
                        async () => {
                            attachmentUrl = await getDownloadURL(uploadTask.snapshot.ref);
                            attachmentName = file.name;
                            resolve(null);
                        }
                    );
                });
            }


            // When a restricted coordinator sends to "Todos os Segmentos" (targetSegment = ''),
            // we resolve their allowed segment IDs so students/teachers outside their scope don't see it.
            let allowedSegmentIds: string[] | null = null;
            if (!targetSegment && coordinator.segment && coordinator.segment !== CoordinationSegment.GERAL) {
                allowedSegmentIds = academicSegments
                    .filter(seg => {
                        if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                            return seg.name === 'Educação Infantil' || seg.name === 'Fundamental I';
                        }
                        if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                            return seg.name === 'Fundamental II' || seg.name === 'Ensino Médio';
                        }
                        return false;
                    })
                    .map(seg => seg.id);
            }

            const announcementData: Partial<Announcement> = {
                title,
                content: editor?.getHTML() || content,
                unit: targetUnit,
                recipient,
                target: {
                    segmentId: targetSegment || null,
                    gradeId: targetGrade || null,
                    class: targetClass || null,
                    shift: (!coordinator.shift || coordinator.shift === 'all') ? (targetShift || null) : coordinator.shift,
                    allowedSegmentIds: allowedSegmentIds,
                },
                attachmentUrl,
                attachmentName,
                authorId: coordinator.id,
                authorName: coordinator.name,
                timestamp: editingAnnouncement?.timestamp || new Date().toISOString(),
                lastUpdated: new Date().toISOString()
            };

            if (editingAnnouncement) {
                await db.collection('announcements').doc(editingAnnouncement.id).update(announcementData);
            } else {
                const newDoc = await db.collection('announcements').add(announcementData);
                
                // NOTIFICATION LOGIC
                if (onCreateNotification) {
                    const notifyTitle = `${isGeneral ? 'Coordenador Geral' : 'Coordenação'}: ${title}`;
                    const notifyMessage = content.replace(/<[^>]*>?/gm, '').substring(0, 100) + (content.length > 100 ? '...' : '');
                    
                    if (recipient === AnnouncementRecipient.COORDINATORS as string) {
                        // Notify all other coordinators of the target unit(s)
                        const targetUnits = targetUnit === 'all' ? (Object.keys(UNIT_LABELS) as SchoolUnit[]) : [targetUnit as SchoolUnit];
                        const coordsToNotify = unitContacts.filter(c => 
                            c.id !== coordinator.id && 
                            targetUnits.includes(c.unit as SchoolUnit)
                        );

                        for (const coord of coordsToNotify) {
                            await onCreateNotification(notifyTitle, notifyMessage, undefined, undefined, coord.id);
                        }
                    }
                }
            }

            alert(editingAnnouncement ? "Comunicado atualizado!" : "Comunicado criado!");
            setIsModalOpen(false);
            resetForm();
        } catch (error) {
            console.error("Erro ao salvar comunicado:", error);
            alert("Erro ao salvar comunicado.");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h3 className="text-lg font-bold text-gray-800">Gerenciar Comunicados</h3>
                    <p className="text-sm text-gray-500">Crie e edite avisos para alunos e professores.</p>
                </div>
                <Button onClick={() => { resetForm(); setIsModalOpen(true); }} className="flex items-center gap-2">
                    <Plus className="w-4 h-4" /> Novo Comunicado
                </Button>
            </div>

            <div className="w-full">
                {(() => {
                    const visibleAnnouncements = announcements;
                    return visibleAnnouncements.length > 0 ? (
                    <div className="col-span-full bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm flex flex-col">
                        {visibleAnnouncements
                            .sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                            .map((ann, idx) => {
                            const isImage = /\.(jpeg|jpg|png|webp|gif)(\?.*)?$/i.test((ann.attachmentName || ann.attachmentUrl || '').split('?')[0]) || 
                                          (ann.attachmentName || ann.attachmentUrl || '').toLowerCase().includes('%2fimage') ||
                                          (ann.attachmentName || ann.attachmentUrl || '').toLowerCase().includes('image_');
                            
                            return (
                            <div key={ann.id} className={`flex items-start gap-3 sm:gap-4 p-4 ${idx !== visibleAnnouncements.length - 1 ? 'border-b border-gray-100' : ''} hover:bg-gray-50 transition-colors`}>
                                <div className="shrink-0 flex items-center gap-2">
                                        {(() => {
                                            const contact = unitContacts.find(c => c.id === ann.authorId);
                                            const photoToDisplay = contact?.photoUrl || (ann.authorId === coordinator.id ? coordinator.photoUrl : null);
                                            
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
                                                </>
                                            );
                                        })()}

                                        {ann.attachmentUrl && isImage && (
                                            <div className="w-12 h-15 sm:w-14 sm:h-17.5 rounded-xl overflow-hidden border-2 border-white shadow-md flex-shrink-0 bg-gray-100 bg-cover bg-center cursor-zoom-in" onClick={() => window.open(ann.attachmentUrl!, '_blank')}>
                                                <img src={ann.attachmentUrl} alt="Anexo" className="w-full h-full object-cover" />
                                            </div>
                                        )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-start gap-2 mb-1">
                                        <div>
                                            <h4 className="text-sm font-black text-blue-950 uppercase leading-snug break-words">
                                                {ann.title}
                                            </h4>
                                            <p className="text-[10px] text-gray-400 font-bold uppercase mt-0.5">
                                                Postado por {ann.authorName || 'Coordenação'}
                                            </p>
                                        </div>
                                        <div className="shrink-0 flex flex-col items-end gap-1">
                                            <span className="text-[9px] font-black px-1.5 py-0.5 bg-blue-50 text-blue-800 rounded-md border border-blue-100 uppercase tracking-tighter">
                                                {ann.recipient === AnnouncementRecipient.COORDINATORS as string ? 'Coordenação' : 
                                                 ann.recipient === AnnouncementRecipient.TEACHERS ? 'Professores' : 
                                                 ann.recipient === AnnouncementRecipient.STUDENTS ? 'Alunos' : 'Geral'}
                                            </span>
                                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                                {new Date(ann.timestamp).toLocaleDateString('pt-BR')}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="prose prose-sm max-w-none text-gray-600 line-clamp-2 text-xs mb-3" dangerouslySetInnerHTML={{ __html: ann.content }} />
                                    
                                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-50 group">
                                        <div className="flex flex-wrap gap-1.5">
                                            {ann.target.segmentId && (
                                                <span className="text-[8px] font-bold px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded uppercase">
                                                    {ann.target.segmentId.split('_').pop()?.toUpperCase()}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="shrink-0 flex flex-col items-end gap-1">
                                    <span className="text-[10px] text-gray-400 mt-0.5 mb-2">
                                        {new Date(ann.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button 
                                            onClick={() => handleEdit(ann)} 
                                            className="text-gray-400 hover:text-blue-600 transition-colors"
                                            title={isGeneral || ann.authorId === coordinator.id ? "Editar" : "Visualizar"}
                                        >
                                            <Search className="w-4 h-4" />
                                        </button>
                                        {(isGeneral || ann.authorId === coordinator.id) && (
                                            <button 
                                                onClick={() => handleDelete(ann.id!)} 
                                                className="text-gray-400 hover:text-red-600 transition-colors"
                                                title="Excluir"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )})}
                    </div>
                    ) : (
                    <div className="col-span-full py-16 bg-white rounded-3xl border-2 border-dashed border-gray-100 flex flex-col items-center justify-center text-center">
                        <Bell className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                        <h3 className="text-gray-400 font-bold uppercase tracking-widest text-xs">Nenhum comunicado encontrado</h3>
                    </div>
                    )
                })()}
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-blue-950/40 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col border border-white/20 animate-zoom-in">
                        {/* Modal Header */}
                        <div className="p-6 pb-2 flex justify-between items-center bg-white">
                            <h2 className="text-xl font-black text-blue-950 uppercase tracking-tight">
                                {isViewingOnly ? 'Visualizar Comunicado' : editingAnnouncement ? 'Editar Comunicado' : 'Novo Comunicado'}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="p-2 text-gray-400 hover:text-blue-950 hover:bg-gray-100 rounded-full transition-all">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        
                        {/* Modal Content */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider pl-1">Título</label>
                                <input 
                                    type="text" 
                                    value={title}
                                    onChange={e => setTitle(e.target.value)}
                                    placeholder="Ex: Reunião de Pais e Mestres"
                                    disabled={isViewingOnly}
                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-gray-700 outline-none focus:border-blue-500 focus:bg-white transition-all disabled:opacity-75 disabled:cursor-not-allowed"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider pl-1">Conteúdo</label>
                                {isViewingOnly ? (
                                    <div className="prose prose-sm max-w-none p-4 min-h-[200px] border border-gray-200 rounded-xl bg-gray-50 overflow-y-auto disabled:opacity-75" dangerouslySetInnerHTML={{ __html: content }} />
                                ) : (
                                    <div className="border border-gray-200 rounded-xl overflow-hidden focus-within:border-blue-500 transition-all">
                                        <MenuBar editor={editor} />
                                        <EditorContent
                                            editor={editor}
                                            className="prose prose-sm max-w-none p-4 focus:outline-none flex-1 overflow-y-auto min-h-[200px] tiptap-editor text-left"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider pl-1">Público-Alvo</label>
                                    <select 
                                        value={recipient}
                                        onChange={e => setRecipient(e.target.value as AnnouncementRecipient)}
                                        disabled={isViewingOnly}
                                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-gray-700 outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                    >
                                        <option value={AnnouncementRecipient.ALL}>Alunos, Pais e Professores</option>
                                        <option value={AnnouncementRecipient.STUDENTS}>Apenas Alunos e Pais</option>
                                        <option value={AnnouncementRecipient.TEACHERS}>Apenas Professores</option>
                                        {isGeneral && <option value={AnnouncementRecipient.COORDINATORS as string}>Apenas Coordenação Pedagógica</option>}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider pl-1">Unidade</label>
                                    {isGeneral ? (
                                        <select
                                            value={targetUnit}
                                            onChange={e => setTargetUnit(e.target.value as SchoolUnit | 'all')}
                                            disabled={isViewingOnly}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-gray-700 outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                        >
                                            <option value="all">Todas as Unidades</option>
                                            {(Object.keys(UNIT_LABELS) as SchoolUnit[]).map(u => (
                                                <option key={u} value={u}>{UNIT_LABELS[u]}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <div className="w-full p-2.5 bg-gray-100 border border-gray-200 rounded-lg text-sm font-bold text-gray-500 cursor-not-allowed flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                            <span className="text-slate-500">
                                                {UNIT_LABELS[coordinator.unit as SchoolUnit] || coordinator.unit}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="bg-blue-50/50 p-4 rounded-xl space-y-4 border border-blue-100">
                                <p className="text-xs font-bold text-blue-900 uppercase tracking-widest flex items-center gap-2">
                                   <Filter className="w-3 h-3" /> Filtros de Segmentação (Opcional)
                                </p>
                                
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase pl-1">Segmento</label>
                                        <select 
                                            value={targetSegment}
                                            onChange={e => { setTargetSegment(e.target.value); setTargetGrade(''); }}
                                            disabled={isViewingOnly}
                                            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                        >
                                            <option value="">Todos os Segmentos</option>
                                            {academicSegments.filter(seg => {
                                                if (!coordinator.segment || coordinator.segment === CoordinationSegment.GERAL) return true;
                                                if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                                                    return seg.name === 'Educação Infantil' || seg.name === 'Fundamental I';
                                                }
                                                if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                                                    return seg.name === 'Fundamental II' || seg.name === 'Ensino Médio';
                                                }
                                                return false;
                                            }).map(seg => (
                                                <option key={seg.id} value={seg.id}>{seg.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase pl-1">Série / Nível</label>
                                        <select 
                                            value={targetGrade}
                                            onChange={e => setTargetGrade(e.target.value)}
                                            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                            disabled={!targetSegment || isViewingOnly}
                                        >
                                            <option value="">Todas as Séries</option>
                                            {academicGrades.filter(g => g.segmentId === targetSegment).map(grade => (
                                                <option key={grade.id} value={grade.id}>{grade.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase pl-1">Turma</label>
                                        <select 
                                            value={targetClass}
                                            onChange={e => setTargetClass(e.target.value as SchoolClass)}
                                            disabled={isViewingOnly}
                                            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                        >
                                            <option value="">Todas as Turmas</option>
                                            {SCHOOL_CLASSES_LIST.map(cls => (
                                                <option key={cls} value={cls}>Turma {cls}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase pl-1">Turno</label>
                                        {(!coordinator.shift || coordinator.shift === 'all') ? (
                                            <select 
                                                value={targetShift}
                                                onChange={e => setTargetShift(e.target.value as SchoolShift)}
                                                disabled={isViewingOnly}
                                                className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                                            >
                                                <option value="">Todos os Turnos</option>
                                                {Object.entries(SHIFT_LABELS).map(([id, label]) => (
                                                    <option key={id} value={id}>{label}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <div className="w-full p-2 bg-gray-100 border border-gray-200 rounded-lg text-xs text-gray-500 cursor-not-allowed">
                                                {SHIFT_LABELS[coordinator.shift as SchoolShift] || coordinator.shift}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider pl-1">Anexo (Opcional)</label>
                                {isViewingOnly ? (
                                    editingAnnouncement?.attachmentUrl ? (
                                        <div className="flex items-center gap-3">
                                            <div className="flex-1 p-3 border border-gray-200 bg-gray-50 rounded-xl flex items-center gap-2 overflow-hidden">
                                                <Package className="w-5 h-5 flex-shrink-0 text-gray-400" />
                                                <span className="truncate text-sm text-gray-600 font-medium">
                                                    {editingAnnouncement.attachmentName || "Arquivo anexado"}
                                                </span>
                                            </div>
                                            <a 
                                                href={editingAnnouncement.attachmentUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-4 py-3 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl flex-shrink-0 transition-colors text-sm font-bold flex items-center gap-2"
                                            >
                                                <Search className="w-4 h-4" /> Visualizar
                                            </a>
                                        </div>
                                    ) : (
                                        <div className="p-3 border border-gray-200 bg-gray-50 rounded-xl text-sm text-gray-400 font-medium italic">
                                            Sem anexo.
                                        </div>
                                    )
                                ) : (
                                    <>
                                        <div className="flex items-center gap-3">
                                            <input 
                                                type="file" 
                                                id="announcement-file-modal"
                                                className="hidden" 
                                                onChange={e => {
                                                    setFile(e.target.files?.[0] || null);
                                                    if (e.target.files?.[0]) setRemovedExistingAttachment(false);
                                                }}
                                                accept=".pdf,.jpeg,.jpg,.png,application/pdf,image/jpeg,image/png"
                                            />
                                            <label 
                                                htmlFor="announcement-file-modal"
                                                className="flex-1 p-3 border-2 border-dashed border-gray-200 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:border-blue-900 hover:bg-blue-50 transition-all text-sm text-gray-500 font-medium overflow-hidden"
                                            >
                                                <Package className="w-5 h-5 flex-shrink-0" />
                                                <span className="truncate">
                                                    {file ? file.name : (editingAnnouncement?.attachmentUrl && !removedExistingAttachment ? (editingAnnouncement.attachmentName || "Arquivo já anexado") : "Clique para anexar PDF ou Imagem")}
                                                </span>
                                            </label>
                                            {(file || (editingAnnouncement?.attachmentUrl && !removedExistingAttachment)) && (
                                                <button 
                                                    type="button" 
                                                    onClick={() => {
                                                        if (file) setFile(null);
                                                        else setRemovedExistingAttachment(true);
                                                    }} 
                                                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg flex-shrink-0 transition-colors"
                                                    title="Remover anexo"
                                                >
                                                    <X className="w-5 h-5" />
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-gray-400 pl-1 font-medium">* Tamanho máximo permitido: 5MB</p>
                                    </>
                                )}
                                {uploadProgress > 0 && (
                                    <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2 overflow-hidden">
                                        <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                            <button 
                                onClick={() => setIsModalOpen(false)}
                                className="px-6 py-2.5 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors uppercase tracking-widest"
                            >
                                {isViewingOnly ? 'Fechar' : 'Cancelar'}
                            </button>
                            {!isViewingOnly && (
                                <Button 
                                    onClick={handleSave} 
                                    disabled={isSaving || !title || !content}
                                    className="min-w-[140px]"
                                >
                                    {isSaving ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                            Salvando...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-4 h-4 mr-2" />
                                            {editingAnnouncement ? 'Salvar Alterações' : 'Publicar Comunicado'}
                                        </>
                                    )}
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

// --- SUB-COMPONENT: LOST AND FOUND (COORDINATOR) ---
const CoordinatorLostFoundView: React.FC<{ unit: SchoolUnit }> = ({ unit }) => {
    const { items, loading: hookLoading, addItem, deliverItem, denyClaim, deleteItem, uploadPhoto } = useLostAndFound(unit);
    const [showAddForm, setShowAddForm] = useState(false);
    const [description, setDescription] = useState('');
    const [location, setLocation] = useState('');
    const [photo, setPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);

    // NEW: Student Profiles Cache for Claimants
    const [studentProfiles, setStudentProfiles] = useState<Record<string, Student>>({});

    // Effect to fetch student profiles for claimed items
    useEffect(() => {
        const fetchStudentProfiles = async () => {
            const uniqueClaimantIds = Array.from(new Set(
                items
                    .filter(item => item.status === 'claimed' && item.claimedByStudentId)
                    .map(item => item.claimedByStudentId!)
            ));

            const missingIds = uniqueClaimantIds.filter(id => !studentProfiles[id]);
            if (missingIds.length === 0) return;

            const newProfiles: Record<string, Student> = {};
            await Promise.all(missingIds.map(async (id) => {
                try {
                    const doc = await db.collection('students').doc(id).get();
                    if (doc.exists) {
                        newProfiles[id] = { id: doc.id, ...doc.data() } as Student;
                    }
                } catch (err) {
                    console.error(`Error fetching student profile ${id}:`, err);
                }
            }));

            if (Object.keys(newProfiles).length > 0) {
                setStudentProfiles(prev => ({ ...prev, ...newProfiles }));
            }
        };

        if (items.length > 0) {
            fetchStudentProfiles();
        }
    }, [items]);

    const [dialogConfig, setDialogConfig] = useState<{
        isOpen: boolean;
        type: 'alert' | 'confirm';
        title: string;
        message: string;
        image?: string;
        onConfirm?: () => void;
        variant?: 'success' | 'danger' | 'warning' | 'info';
    }>({ isOpen: false, type: 'alert', title: '', message: '' });

    const showDialog = (config: Omit<typeof dialogConfig, 'isOpen'>) => {
        setDialogConfig({ ...config, isOpen: true });
    };

    const closeDialog = () => setDialogConfig(prev => ({ ...prev, isOpen: false }));

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setPhoto(file);
            const reader = new FileReader();
            reader.onloadend = () => setPhotoPreview(reader.result as string);
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!description || !location) return;

        setUploading(true);
        try {
            let photoUrl = '';
            if (photo) {
                photoUrl = await uploadPhoto(photo);
            }

            await addItem({
                unit,
                description,
                locationFound: location,
                createdBy: 'coordinator',
                photoUrl
            });

            setDescription('');
            setLocation('');
            setPhoto(null);
            setPhotoPreview(null);
            setShowAddForm(false);
            showDialog({
                type: 'alert',
                title: 'Sucesso',
                message: 'Item cadastrado com sucesso!',
                variant: 'success'
            });
        } catch (error) {
            console.error("Erro ao salvar item:", error);
            showDialog({
                type: 'alert',
                title: 'Erro',
                message: 'Não foi possível salvar o item. Verifique sua conexão.',
                variant: 'danger'
            });
        } finally {
            setUploading(false);
        }
    };

    const handleDeliver = async (itemId: string, description: string, photoUrl?: string) => {
        showDialog({
            type: 'confirm',
            title: 'Confirmar Entrega',
            message: `Deseja confirmar a entrega de "${description}"?\n(O registro será arquivado automaticamente em 2 dias)`,
            image: photoUrl,
            onConfirm: async () => {
                try {
                    await deliverItem(itemId);
                } catch (error) {
                    console.error("Erro ao entregar item:", error);
                    showDialog({
                        type: 'alert',
                        title: 'Erro',
                        message: 'Não foi possível marcar o item como entregue.',
                        variant: 'danger'
                    });
                }
            }
        });
    };

    const handleDenyClaim = async (itemId: string, description: string, studentName: string, photoUrl?: string) => {
        showDialog({
            type: 'confirm',
            title: 'Negar Reivindicação',
            message: `Tem certeza que deseja NEGAR a reivindicação de "${description}" feita por ${studentName}? O item voltará a ficar disponível para outros alunos.`,
            image: photoUrl,
            variant: 'warning',
            onConfirm: async () => {
                try {
                    await denyClaim(itemId);
                } catch (error) {
                    console.error("Erro ao negar reivindicação:", error);
                    showDialog({
                        type: 'alert',
                        title: 'Erro',
                        message: 'Não foi possível negar a reivindicação.',
                        variant: 'danger'
                    });
                }
            }
        });
    };

    const handleDelete = async (itemId: string, description: string, photoUrl?: string) => {
        showDialog({
            type: 'confirm',
            title: 'Excluir Item',
            message: `Tem certeza que deseja EXCLUIR permanentemente o item "${description}"? Esta ação não pode ser desfeita.`,
            image: photoUrl,
            variant: 'danger',
            onConfirm: async () => {
                try {
                    await deleteItem(itemId, photoUrl);
                } catch (error) {
                    console.error("Erro ao excluir item:", error);
                    showDialog({
                        type: 'alert',
                        title: 'Erro',
                        message: 'Não foi possível excluir o item.',
                        variant: 'danger'
                    });
                }
            }
        });
    };

    if (hookLoading && items.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 text-blue-950 animate-spin mb-4" />
                <p className="text-gray-500 font-bold uppercase text-xs tracking-widest">Carregando itens...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-300 pb-20">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm gap-4 sm:gap-2">
                <div>
                    <h2 className="text-lg sm:text-xl font-black text-blue-950 uppercase tracking-tight">Gestão de Achados e Perdidos</h2>
                    <p className="text-[10px] sm:text-xs text-gray-400 font-bold uppercase tracking-wider mt-0.5">Controle unitário de itens</p>
                </div>
                <button
                    onClick={() => setShowAddForm(!showAddForm)}
                    className="flex items-center justify-center gap-2 bg-blue-950 text-white px-5 py-3 sm:py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-blue-950/20 hover:bg-black transition-all active:scale-95 w-full sm:w-auto"
                >
                    {showAddForm ? <ArrowLeft className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    {showAddForm ? 'Voltar' : 'Registrar Item'}
                </button>
            </div>

            {showAddForm ? (
                <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xl max-w-xl mx-auto animate-in zoom-in-95 duration-200">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="block text-[10px] font-black uppercase text-gray-400 mb-1.5 ml-1 tracking-widest">Descrição do Objeto</label>
                            <Input
                                placeholder="Descreva o item detalhadamente..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="h-12 bg-gray-50 border-gray-200 rounded-xl font-bold"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-black uppercase text-gray-400 mb-1.5 ml-1 tracking-widest">Local Encontrado</label>
                            <Input
                                placeholder="Onde foi encontrado?"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                className="h-12 bg-gray-50 border-gray-200 rounded-xl font-bold"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-black uppercase text-gray-400 mb-1.5 ml-1 tracking-widest">Foto (Opcional)</label>
                            {photoPreview ? (
                                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-blue-950/10">
                                    <img src={photoPreview} alt="Preview" className="w-full h-full object-cover" />
                                    <button
                                        type="button"
                                        onClick={() => { setPhoto(null); setPhotoPreview(null); }}
                                        className="absolute top-3 right-3 p-2 bg-white/90 backdrop-blur-sm rounded-full text-red-600 shadow-lg"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </div>
                            ) : (
                                <label className="flex flex-col items-center justify-center w-full aspect-video rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:bg-blue-50 transition-all cursor-pointer">
                                    <Camera className="w-8 h-8 text-blue-950 mb-2" />
                                    <span className="text-xs font-bold text-gray-500 uppercase">Tirar Foto / Upload</span>
                                    <input type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
                                </label>
                            )}
                        </div>
                        <button
                            type="submit"
                            disabled={uploading}
                            className="w-full h-14 bg-blue-950 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-950/20 hover:bg-black transition-all disabled:opacity-50"
                        >
                            {uploading ? 'Salvando...' : 'Cadastrar Registro'}
                        </button>
                    </form>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[...items].sort((a, b) => {
                        if (a.status === 'delivered' && b.status !== 'delivered') return 1;
                        if (a.status !== 'delivered' && b.status === 'delivered') return -1;
                        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
                    }).map((item) => {
                        const isDelivered = item.status === 'delivered';
                        return (
                            <div key={item.id} className={`bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all hover:shadow-md ${isDelivered ? 'opacity-50 grayscale blur-[1px]' : ''}`}>
                                <div className="aspect-square bg-gray-100 relative overflow-hidden flex items-center justify-center">
                                    {item.photoUrl ? (
                                        <img src={item.photoUrl} alt={item.description} className="w-full h-full object-cover" />
                                    ) : (
                                        <Package className="w-12 h-12 text-gray-300" />
                                    )}
                                    <div className="absolute top-3 right-3">
                                        <span className={`text-[9px] font-black uppercase px-2 py-1 rounded-md shadow-sm tracking-widest ${item.status === 'active' ? 'bg-blue-950 text-white' :
                                            item.status === 'claimed' ? 'bg-orange-500 text-white' :
                                                'bg-green-600 text-white'
                                            }`}>
                                            {item.status === 'active' ? 'Ativo' :
                                                item.status === 'claimed' ? 'Reivindicado' :
                                                    'Entregue'}
                                        </span>
                                    </div>
                                </div>
                                <div className="p-4 space-y-3">
                                    <h4 className="font-black text-blue-950 text-sm leading-tight uppercase line-clamp-2">{item.description}</h4>
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 text-gray-400">
                                            <Search className="w-3 h-3" />
                                            <span className="text-[10px] font-bold uppercase">{item.locationFound}</span>
                                        </div>
                                        <div className="flex items-center gap-2 text-gray-400">
                                            <Clock className="w-3 h-3" />
                                            <span className="text-[10px] font-bold uppercase">
                                                Publicado: {new Date(item.timestamp).toLocaleDateString()} às {new Date(item.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        {isDelivered && item.deliveredAt && (
                                            <div className="flex items-center gap-2 text-green-600">
                                                <CheckCircle2 className="w-3 h-3" />
                                                <span className="text-[10px] font-bold uppercase">
                                                    Entregue: {new Date(item.deliveredAt).toLocaleDateString()} às {new Date(item.deliveredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {(item.status === 'claimed' || item.status === 'delivered') && (
                                        <div className={`p-2.5 rounded-xl border mb-2 transition-colors flex gap-3 ${item.status === 'delivered'
                                            ? 'bg-gray-50 border-gray-100'
                                            : 'bg-orange-50 border-orange-100'
                                            }`}>
                                            {/* Student Photo (3x4 Ratio) */}
                                            <div className="flex-shrink-0">
                                                <div className={`w-12 h-16 rounded-lg overflow-hidden border ${item.status === 'delivered' ? 'border-gray-200' : 'border-orange-200'
                                                    } bg-white flex items-center justify-center shadow-sm`}>
                                                    {item.claimedByStudentId && studentProfiles[item.claimedByStudentId]?.photoUrl ? (
                                                        <img
                                                            src={studentProfiles[item.claimedByStudentId].photoUrl}
                                                            alt={item.claimedByStudentName}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <User className={`w-6 h-6 ${item.status === 'delivered' ? 'text-gray-300' : 'text-orange-300'}`} />
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className={`flex items-center gap-2 mb-0.5 ${item.status === 'delivered' ? 'text-gray-500' : 'text-orange-600'
                                                    }`}>
                                                    <span className="text-[9px] font-black uppercase tracking-wider">
                                                        {item.status === 'delivered' ? 'Entregue para:' : 'Reivindicado p/:'}
                                                    </span>
                                                </div>
                                                <p className={`text-xs font-black ${item.status === 'delivered' ? 'text-gray-600' : 'text-gray-800'
                                                    } break-words line-clamp-2 leading-tight`}>
                                                    {item.claimedByStudentName}
                                                </p>
                                                <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 items-center">
                                                    {item.claimedByStudentGrade && (
                                                        <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider ${item.status === 'delivered'
                                                            ? 'text-gray-600 bg-gray-200/50'
                                                            : 'text-orange-700 bg-orange-100/50'
                                                            }`}>
                                                            {item.claimedByStudentGrade}
                                                        </span>
                                                    )}
                                                    {(item.claimedByStudentClass || item.claimedByStudentShift) && (
                                                        <span className={`text-[8px] font-bold uppercase whitespace-nowrap ${item.status === 'delivered'
                                                            ? 'text-gray-400'
                                                            : 'text-orange-600/70'
                                                            }`}>
                                                            {item.claimedByStudentClass && `Turma ${item.claimedByStudentClass}`}
                                                            {item.claimedByStudentClass && item.claimedByStudentShift && ' | '}
                                                            {item.claimedByStudentShift && (SHIFT_LABELS[item.claimedByStudentShift as SchoolShift] || item.claimedByStudentShift)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex gap-2">
                                        {item.status !== 'delivered' && (
                                            <div className="flex-1 flex gap-2">
                                                <button
                                                    disabled={item.status === 'active'}
                                                    onClick={() => handleDeliver(item.id, item.description, item.photoUrl)}
                                                    className={`flex-1 py-2.5 rounded-xl font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2 group ${item.status === 'active'
                                                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed shadow-none border border-gray-100'
                                                        : 'bg-green-600 hover:bg-green-700 text-white shadow-green-100'
                                                        }`}
                                                    title={item.status === 'active' ? "Aguardando reivindicação do aluno" : "Confirmar entrega"}
                                                >
                                                    <div className={`w-5 h-5 rounded-lg flex items-center justify-center transition-transform ${item.status === 'active' ? 'bg-gray-200' : 'bg-white/20 group-hover:scale-110'
                                                        }`}>
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                    </div>
                                                    ENTREGUE
                                                </button>

                                                {item.status === 'claimed' && (
                                                    <button
                                                        onClick={() => handleDenyClaim(item.id, item.description, item.claimedByStudentName || 'Aluno', item.photoUrl)}
                                                        className="px-3 py-2.5 bg-orange-50 text-orange-600 hover:bg-orange-100 rounded-xl font-bold text-[10px] transition-colors border border-orange-200/50 flex flex-col items-center justify-center line-tight"
                                                        title="Negar Reivindicação"
                                                    >
                                                        <X className="w-3.5 h-3.5 mb-0.5" />
                                                        NEGAR
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        <button
                                            onClick={() => handleDelete(item.id, item.description, item.photoUrl)}
                                            className="p-2.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl font-bold text-xs transition-colors border border-red-200/50 flex items-center justify-center"
                                            title="Excluir Item"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {items.length === 0 && (
                        <div className="col-span-full py-20 bg-white rounded-3xl border-2 border-dashed border-gray-100 flex flex-col items-center justify-center text-center">
                            <Package className="w-12 h-12 text-gray-200 mb-4" />
                            <h3 className="text-gray-400 font-black uppercase tracking-widest text-xs">Sem itens no momento</h3>
                        </div>
                    )}
                </div>
            )
            }
            {
                dialogConfig.isOpen && (
                    <Dialog
                        {...dialogConfig}
                        onConfirm={() => {
                            closeDialog();
                            dialogConfig.onConfirm?.();
                        }}
                        onCancel={closeDialog}
                    />
                )
            }
        </div >
    );
};

// Types for Grade coordination (copied/adapted from AdminDashboard)

interface CoordinationGradeEntry {
    id: string; // Document ID
    studentId: string;
    subject: Subject;
    bimesters: {
        bimester1: BimesterData;
        bimester2: BimesterData;
        bimester3: BimesterData;
        bimester4: BimesterData;
    };
    recuperacaoFinal: number | null;
    mediaAnual: number | null;
    mediaFinal: number | null;
    situacaoFinal: 'Aprovado' | 'Recuperação' | 'Reprovado' | 'Cursando' | 'Pendente';
    teacherId?: string;
    teacherName?: string;
    lastUpdated: string;

    // Approval Flags
    mediaAnualApproved?: boolean;
    recuperacaoFinalApproved?: boolean; // Default true if undefined (legacy), false means pending
}

interface CoordinatorDashboardProps {
    coordinator: UnitContact;
    onLogout: () => void;
    onCreateNotification?: (title: string, message: string, studentId?: string, teacherId?: string, coordinatorId?: string) => Promise<void>;
    academicSettings?: any;
    earlyChildhoodReports?: EarlyChildhoodReport[];
    tickets?: Ticket[];
    announcements?: Announcement[];
    calendarEvents?: CalendarEvent[];
    classSchedules?: ClassSchedule[];
    unitContacts?: UnitContact[]; // For formatting titles dynamically
    notifications?: AppNotification[];
    onDeleteNotification?: (id: string) => Promise<void>;
}

// NOVO: Helper dinâmico de pronomes
export function getCoordinatorTitle(gender?: 'M' | 'F' | string, role?: string, unit?: string) {
    const isFemale = gender === 'F';
    const isGen = role === 'GENERAL_COORDINATOR' || role === 'admin_geral' || unit === 'all';
    if (isGen) {
        return isFemale ? 'Coordenadora Geral' : 'Coordenador Geral';
    }
    return isFemale ? 'Coordenadora' : 'Coordenador';
}

// --- SUB-COMPONENT: PHOTOGRAPHER DEMANDS (COORDINATOR) ---
const CoordinatorPhotographerDemands: React.FC<{ unit: SchoolUnit, coordinator: { id: string, name: string } }> = ({ unit, coordinator }) => {
    const [demands, setDemands] = useState<PhotographerDemand[]>([]);
    const [photographers, setPhotographers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [isPhotoModalOpen, setIsPhotoModalOpen] = useState<{isOpen: boolean, url: string}>({isOpen: false, url: ''});

    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [reason, setReason] = useState('');

    useEffect(() => {
        const fetchPhotographers = async () => {
            try {
                const photoSnap = await db.collection('photographers').get();
                const photosData = photoSnap.docs
                    .map(doc => ({ id: doc.id, ...doc.data() } as any))
                    .filter(p => p.unit === 'all' || p.unit === unit);
                setPhotographers(photosData);
            } catch (err) {
                console.error("Erro buscar fotógrafos:", err);
            }
        };
        fetchPhotographers();

        const unsubscribe = db.collection('photographer_demands')
            .where('unit', '==', unit)
            .onSnapshot((snap) => {
                const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as PhotographerDemand));
                setDemands(data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
                setLoading(false);
            }, (error) => {
                console.error("Erro listener demandas:", error);
                setLoading(false);
            });

        return () => unsubscribe();
    }, [unit]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!date || !time || !reason) return;

        try {
            const newDemand: Omit<PhotographerDemand, 'id'> = {
                unit,
                coordinatorId: coordinator.id,
                coordinatorName: coordinator.name,
                date,
                time,
                reason,
                status: 'pending',
                createdAt: new Date().toISOString()
            };

            const docRef = await db.collection('photographer_demands').add(newDemand);

            setDate('');
            setTime('');
            setReason('');
            setShowForm(false);
            alert("Solicitação enviada com sucesso ao fotógrafo da unidade.");
        } catch (error) {
            console.error("Erro salvar demanda:", error);
            alert("Erro ao salvar solicitação.");
        }
    };

    const handleAcceptSuggestion = async (demand: PhotographerDemand) => {
        try {
            const now = new Date().toISOString();
            await db.collection('photographer_demands').doc(demand.id).update({
                date: demand.suggestedDate,
                time: demand.suggestedTime,
                status: 'confirmed',
                confirmedAt: now,
                // Clear suggestions after acceptance
                suggestedDate: null,
                suggestedTime: null,
                suggestedAt: null
            });
            alert("Sugestão aceita e agendamento confirmado!");
        } catch (error) {
            console.error("Erro ao aceitar sugestão:", error);
            alert("Erro ao aceitar sugestão.");
        }
    };

    const handleDelete = async (demandId: string) => {
        if (!window.confirm("Você tem certeza que deseja cancelar e excluir esta solicitação?")) return;
        try {
            await db.collection('photographer_demands').doc(demandId).delete();
        } catch (error) {
            console.error("Erro delete:", error);
        }
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                <div>
                    <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                        <Camera className="text-orange-600 w-6 h-6" />
                        Agendar Fotógrafo
                    </h2>
                    <p className="text-sm text-slate-500 font-medium">Solicite a presença do fotógrafo na unidade</p>
                    
                    {photographers.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-4">
                            {photographers.map(p => (
                                <div key={p.id} className="flex items-center gap-3 bg-slate-50 border border-slate-100 p-2 pr-4 rounded-full">
                                    {p.photoUrl ? (
                                        <button 
                                            onClick={() => setIsPhotoModalOpen({isOpen: true, url: p.photoUrl})}
                                            className="w-10 h-10 rounded-full overflow-hidden shrink-0 border-2 border-white shadow-sm hover:scale-105 transition-transform"
                                        >
                                            <img src={p.photoUrl} alt={p.name} className="w-full h-full object-cover" />
                                        </button>
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center shrink-0 border-2 border-white shadow-sm">
                                            <Camera className="w-4 h-4 text-slate-400" />
                                        </div>
                                    )}
                                    <div className="flex flex-col">
                                        <span className="text-xs font-bold text-slate-700 leading-tight">{p.name}</span>
                                        <span className="text-[10px] text-slate-500 leading-tight">Fotógrafo Responsável</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                {!showForm && (
                    <button
                        onClick={() => setShowForm(true)}
                        className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-md shadow-orange-600/20 text-sm w-full sm:w-auto justify-center shrink-0"
                    >
                        <Plus className="w-4 h-4" /> Nova Solicitação
                    </button>
                )}
            </div>

            {showForm && (
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 animate-in slide-in-from-top-4">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-slate-700">Nova Solicitação de Presença</h3>
                        <button onClick={() => setShowForm(false)} className="text-slate-400 hover:bg-slate-100 p-2 rounded-full">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Data da Visita</label>
                                <Input required type="date" value={date} onChange={e => setDate(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Horário Previsto</label>
                                <Input required type="time" value={time} onChange={e => setTime(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Motivo / Evento</label>
                            <textarea
                                required
                                value={reason}
                                onChange={e => setReason(e.target.value)}
                                className="w-full p-4 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all font-medium text-slate-700 resize-none h-32"
                                placeholder="Ex: Fotos das turmas do 3º Ano, Feira de Ciências..."
                            ></textarea>
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                            <button type="button" onClick={() => setShowForm(false)} className="px-6 py-2.5 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors">Cancelar</button>
                            <button type="submit" className="px-6 py-2.5 rounded-xl font-bold text-white bg-orange-600 hover:bg-orange-700 transition-colors shadow-md shadow-orange-600/20 flex items-center gap-2">
                                <Check className="w-4 h-4" /> Enviar Solicitação
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-slate-400" />
                    Histórico de Solicitações
                </h3>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                        <Loader2 className="w-8 h-8 animate-spin text-orange-400 mb-4" />
                        <span className="text-sm font-medium">Buscando histórico...</span>
                    </div>
                ) : demands.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        <Camera className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                        <p className="text-slate-500 font-medium">Nenhuma solicitação de fotógrafo registrada.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {demands.map(demand => (
                            <div key={demand.id} className="border border-slate-200 rounded-2xl p-4 bg-slate-50 relative group">
                                <button
                                    onClick={() => handleDelete(demand.id)}
                                    className="absolute top-4 right-4 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all bg-white p-1.5 rounded-full shadow-sm"
                                    title="Excluir solicitação"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>

                                <div className="bg-slate-50 rounded-2xl p-4 mb-3">
                                    <div className="flex items-start gap-3 mb-4">
                                        <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center shrink-0">
                                            <CalendarIcon className="w-5 h-5 text-orange-600" />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5 tracking-tight">Data Solicitada</span>
                                            <span className="text-sm font-black text-slate-800">
                                                {demand.date.split('-').reverse().join('/')} às {demand.time}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl p-3 border border-slate-100 mb-4">
                                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{demand.reason}</p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-2 border-t border-slate-200/50 pt-3">
                                        <div className="flex items-center justify-between text-[10px] font-bold">
                                            <span className="text-slate-400 uppercase">Solicitante:</span>
                                            <span className="text-slate-800 font-black">{demand.coordinatorName || 'Coordenação'}</span>
                                        </div>
                                        <div className="flex items-center justify-between text-[10px] font-bold">
                                            <span className="text-slate-400 uppercase">Postado em:</span>
                                            <span className="text-slate-800 font-black">{new Date(demand.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>
                                        {demand.readAt && (
                                            <div className="flex items-center justify-between text-[10px] font-bold">
                                                <span className="text-blue-500 uppercase">Lido em:</span>
                                                <span className="text-slate-800 font-black">{new Date(demand.readAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                            </div>
                                        )}
                                        {demand.confirmedAt && (
                                            <div className="flex items-center justify-between text-[10px] font-bold">
                                                <span className="text-blue-950/60 uppercase">Confirmado em:</span>
                                                <div className="flex flex-col items-end">
                                                    <span className="text-slate-800 font-black">{new Date(demand.confirmedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                                    {(() => {
                                                         const pName = demand.photographerName || 
                                                             (demand.photographerId ? photographers.find(p => p.id === demand.photographerId)?.name : null) ||
                                                             (photographers.length === 1 ? photographers[0].name : null);
                                                         return pName ? (
                                                             <span className="text-orange-500 font-bold text-[9px] uppercase tracking-wider">{pName}</span>
                                                         ) : null;
                                                     })()}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {demand.status === 'suggested' && (
                                        <div className="mt-4 p-3 bg-orange-50 rounded-xl border border-orange-200">
                                            <p className="text-[10px] font-bold text-orange-600 uppercase mb-2 flex items-center gap-1">
                                                <AlertTriangle className="w-3 h-3" />
                                                {demand.photographerName || 'Fotógrafo'} sugeriu novo horário:
                                            </p>
                                            <p className="text-sm font-black text-blue-950 mb-3">
                                                {demand.suggestedDate?.split('-').reverse().join('/')} às {demand.suggestedTime}
                                            </p>
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={() => handleAcceptSuggestion(demand)}
                                                    className="flex-1 py-2 bg-blue-950 text-white text-[10px] font-black uppercase rounded-lg shadow-sm hover:bg-blue-900 transition-colors"
                                                >
                                                    Aceitar Sugestão
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(demand.id)}
                                                    className="flex-1 py-2 bg-white border border-blue-200 text-blue-950 text-[10px] font-black uppercase rounded-lg hover:bg-blue-50 transition-colors"
                                                >
                                                    Recusar / Excluir
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <div className="mt-3 flex justify-end">
                                        <div className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${demand.status === 'confirmed' ? 'bg-blue-950 text-white border border-blue-900' :
                                            demand.status === 'read' ? 'bg-blue-100 text-blue-700 border border-blue-200' :
                                                demand.status === 'cancelled' ? 'bg-gray-100 text-gray-500 border border-gray-200' :
                                                    demand.status === 'suggested' ? 'bg-orange-100 text-orange-700 border border-orange-200' :
                                                        'bg-orange-50 text-orange-600 border border-orange-100'
                                            }`}>
                                            {demand.status === 'confirmed' && 'Confirmado'}
                                            {demand.status === 'read' && 'O Fotógrafo Leu'}
                                            {demand.status === 'cancelled' && 'Cancelado'}
                                            {demand.status === 'suggested' && 'Sugestão Enviada'}
                                            {demand.status === 'pending' && 'Pendente'}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Photo Enlarge Modal */}
            {isPhotoModalOpen.isOpen && (
                <div 
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setIsPhotoModalOpen({isOpen: false, url: ''})}
                >
                    <div 
                        className="relative max-w-sm w-full animate-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <button 
                            className="absolute -top-12 right-0 text-white hover:text-gray-300 transition-colors bg-black/50 p-2 rounded-full"
                            onClick={() => setIsPhotoModalOpen({isOpen: false, url: ''})}
                        >
                            <X className="w-8 h-8" />
                        </button>
                        <img 
                            src={isPhotoModalOpen.url} 
                            alt="Fotógrafo" 
                            className="w-full h-auto rounded-3xl border-4 border-white shadow-2xl"
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

// ─── Grade Selection Store ───────────────────────────────────────────────────
// Uses a ref-based store so checkbox toggles NEVER cause a re-render of the
// heavy CoordinatorDashboard component. Each lightweight sub-component
// subscribes to the store and manages its own local state.
type GradeSelStore = {
    state: Record<string, Set<string>>;
    checkboxSetters: Map<string, React.Dispatch<React.SetStateAction<boolean>>>;
    selectAllSetters: Map<string, React.Dispatch<React.SetStateAction<boolean>>>;
    footerSetters: Map<string, React.Dispatch<React.SetStateAction<number>>>;
};

// Individual row checkbox — subscribes to store, zero parent re-renders
const GradeRowCheckbox = React.memo(({
    gradeId,
    studentId,
    storeRef,
    onToggle,
}: {
    gradeId: string;
    studentId: string;
    storeRef: React.MutableRefObject<GradeSelStore>;
    onToggle: (studentId: string, gradeId: string) => void;
}) => {
    const [checked, setChecked] = useState(false);
    const key = `${studentId}::${gradeId}`;
    useEffect(() => {
        storeRef.current.checkboxSetters.set(key, setChecked);
        setChecked((storeRef.current.state[studentId] || new Set()).has(gradeId));
        return () => { storeRef.current.checkboxSetters.delete(key); };
    }, [key, studentId, gradeId, storeRef]);
    return (
        <input
            type="checkbox"
            className="w-5 h-5 accent-blue-950 cursor-pointer rounded"
            title="Selecionar para aprovar"
            checked={checked}
            onChange={() => onToggle(studentId, gradeId)}
        />
    );
});

// Select-all header checkbox — subscribes to store
const SelectAllCheckbox = React.memo(({
    studentId,
    gradeIds,
    storeRef,
    onToggleAll,
}: {
    studentId: string;
    gradeIds: string[];
    storeRef: React.MutableRefObject<GradeSelStore>;
    onToggleAll: (studentId: string, gradeIds: string[]) => void;
}) => {
    const [checked, setChecked] = useState(false);
    useEffect(() => {
        storeRef.current.selectAllSetters.set(studentId, setChecked);
        return () => { storeRef.current.selectAllSetters.delete(studentId); };
    }, [studentId, storeRef]);
    return (
        <input
            type="checkbox"
            className="w-4 h-4 accent-blue-950 cursor-pointer"
            title="Selecionar todas"
            checked={checked}
            onChange={() => onToggleAll(studentId, gradeIds)}
        />
    );
});

// Approve footer — subscribes to store for count, calls parent for approval
const StudentApproveFooter = React.memo(({
    studentId,
    storeRef,
    onApprove,
    isApproving,
}: {
    studentId: string;
    storeRef: React.MutableRefObject<GradeSelStore>;
    onApprove: (studentId: string) => void;
    isApproving: boolean;
}) => {
    const [count, setCount] = useState(0);
    useEffect(() => {
        storeRef.current.footerSetters.set(studentId, setCount);
        return () => { storeRef.current.footerSetters.delete(studentId); };
    }, [studentId, storeRef]);
    return (
        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/60 flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">
                {count > 0 ? `${count} disciplina(s) selecionada(s)` : 'Nenhuma disciplina selecionada'}
            </span>
            <button
                onClick={() => onApprove(studentId)}
                disabled={count === 0 || isApproving}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-xs font-bold uppercase rounded-lg shadow-sm transition-all hover:scale-[1.02] disabled:scale-100"
            >
                <span>✅</span>
                <span>Aprovar Selecionadas</span>
            </button>
        </div>
    );
});

const OccurrenceDescription: React.FC<{
    text: string;
    id: string;
    isExpanded: boolean;
    onToggle: () => void;
}> = ({ text, id, isExpanded, onToggle }) => {
    const [isTruncated, setIsTruncated] = useState(false);
    const textRef = useRef<HTMLParagraphElement>(null);

    useEffect(() => {
        const checkOverflow = () => {
            if (textRef.current) {
                if (!isExpanded) {
                    setIsTruncated(textRef.current.scrollHeight > textRef.current.clientHeight);
                }
            }
        };

        const timeoutId = setTimeout(checkOverflow, 50);
        window.addEventListener('resize', checkOverflow);
        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener('resize', checkOverflow);
        };
    }, [text, isExpanded]);

    if (!text) return null;

    return (
        <div>
            <p
                ref={textRef}
                className={`text-xs text-gray-600 leading-relaxed ${isExpanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}
            >
                {text}
            </p>
            {(isTruncated || isExpanded) && (
                <button
                    onClick={onToggle}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-bold mt-1 uppercase tracking-wider focus:outline-none transition-colors"
                >
                    {isExpanded ? 'Ver menos' : 'Ver mais'}
                </button>
            )}
        </div>
    );
};

export const CoordinatorDashboard: React.FC<CoordinatorDashboardProps> = ({
    coordinator,
    onLogout,
    onCreateNotification,
    academicSettings,
    earlyChildhoodReports = [],
    tickets: _tickets = [],
    announcements: _announcements = [],
    calendarEvents: _calendarEvents = [],
    classSchedules: _classSchedules = [],
    unitContacts = [],
    notifications = [],
    onDeleteNotification
}) => {
    // --- LOCAL SYNC OVERRIDES FOR GENERAL COORDINATORS ---
    // Instead of relying exclusively on App.tsx which is bound to 'all', we manage these locally to obey currentUnit
    const [localAnnouncements, setLocalAnnouncements] = useState<Announcement[]>(_announcements);
    const [localCalendarEvents, setLocalCalendarEvents] = useState<CalendarEvent[]>(_calendarEvents);
    const [localClassSchedules, setLocalClassSchedules] = useState<ClassSchedule[]>(_classSchedules);
    const [localTickets, setLocalTickets] = useState<Ticket[]>(_tickets);

    const announcements = coordinator.unit === 'all' ? localAnnouncements : _announcements;
    const calendarEvents = coordinator.unit === 'all' ? localCalendarEvents : _calendarEvents;
    const classSchedules = coordinator.unit === 'all' ? localClassSchedules : _classSchedules;
    const tickets = coordinator.unit === 'all' ? localTickets : _tickets;
    // --- ACADEMIC DATA ---
    const { segments: academicSegments, grades: academicGrades, subjects: academicSubjects, matrices, loading: loadingAcademic } = useAcademicData();

    // NEW: Filtered segments based on coordinator competence
    const filteredSegments = useMemo(() => {
        if (!academicSegments.length) return [];
        if (coordinator.segment === CoordinationSegment.GERAL || !coordinator.segment) {
            return academicSegments;
        }

        const allowedIds = coordinator.segment === CoordinationSegment.INFANTIL_FUND1
            ? ['seg_infantil', 'seg_fund_1']
            : ['seg_fund_2', 'seg_medio'];

        return academicSegments.filter(s => allowedIds.includes(s.id));
    }, [academicSegments, coordinator.segment]);

    // --- STATE ---

    // NEW: General Coordinator Unit State
    const [currentUnit, setCurrentUnit] = useState<string>(
        coordinator.unit !== 'all' ? coordinator.unit : 'unit_bs' // Default to Boa Sorte if general
    );

    const [quickClassFilter, setQuickClassFilter] = useState<string>('all');
    const [quickGradeFilter, setQuickGradeFilter] = useState<string>('all');
    const [quickShiftFilter, setQuickShiftFilter] = useState<string>('all');

    // --- Student Report Modal Search State ---
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [selectedReportStudent, setSelectedReportStudent] = useState<Student | null>(null);
    const [reportSearchTerm, setReportSearchTerm] = useState('');
    const [reportSearchDropdownOpen, setReportSearchDropdownOpen] = useState(false);

    const currentUnitInfo = {
        address: 'Expansivo Rede de Ensino',
        cep: '59000-000',
        phone: '(84) 3232-0000',
        email: 'contato@expansivo.com.br',
        cnpj: '00.000.000/0001-00'
    };

    const [filteredReportStudents, setFilteredReportStudents] = useState<Student[]>([]);

    useEffect(() => {
        const fetchStudents = async () => {
            if (!reportSearchTerm || reportSearchTerm.length < 3) {
                setFilteredReportStudents([]);
                return;
            }
            try {
                const searchUnit = coordinator.unit === 'all' || coordinator.role === 'admin_geral' ? currentUnit : coordinator.unit;
                
                const snap = await db.collection('students')
                    .where('unit', '==', searchUnit)
                    .get();
                
                const termLower = reportSearchTerm.toLowerCase();
                const matched = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student)).filter(s => {
                    const nameMatch = s.name ? String(s.name).toLowerCase().includes(termLower) : false;
                    const codeMatch = s.code ? String(s.code).toLowerCase().includes(termLower) : false;
                    
                    if (!(nameMatch || codeMatch)) return false;

                    // REGRA DE STATUS: Apenas alunos CURSANDO ou ATIVO aparecem nos relatórios
                    if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

                    // Apply Segment Filtering
                    const isGeneralCoordinator = coordinator.role === 'admin_geral' || coordinator.role === 'GENERAL_COORDINATOR' || coordinator.unit === 'all';
                    if (!isGeneralCoordinator && coordinator.segment) {
                        const studentSegment = parseGradeLevel(s.gradeLevel || '').level;
                        if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                            if (studentSegment !== 'Educação Infantil' && studentSegment !== 'Fundamental I') return false;
                        } else if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                            if (studentSegment !== 'Fundamental II' && studentSegment !== 'Ensino Médio') return false;
                        }
                    }

                    return true;
                });
                
                setFilteredReportStudents(matched);
            } catch (error) {
                console.error('Error searching students for report:', error);
            }
        };

        const debounceTimer = setTimeout(fetchStudents, 500);
        return () => clearTimeout(debounceTimer);
    }, [reportSearchTerm, coordinator.unit, coordinator.role, currentUnit]);
    const [quickSubjectFilter, setQuickSubjectFilter] = useState<string>('all');
    // Default filter = bimester BEFORE the current one (per academic calendar), never below 1
    const getTodayBimester = (): number =>
        Math.max(1, getDynamicBimester(new Date().toLocaleDateString('en-CA'), academicSettings) - 1);
    const [quickBimesterFilter, setQuickBimesterFilter] = useState<string | number>(() => getTodayBimester());

    // Sync Bimester Filter with the default (previous bimester)
    useEffect(() => {
        setQuickBimesterFilter(getTodayBimester());
    }, [academicSettings]);

    // Informative message for Coordinator grade approvals
    const [gradeApprovalMessage, setGradeApprovalMessage] = useState<string>('');
    useEffect(() => {
        db.collection('school_config').doc('global').get().then(snap => {
            if (snap.exists) setGradeApprovalMessage(snap.data()?.gradeApprovalMessage || '');
        }).catch(() => {});
    }, []);

    // NEW: Navigation State
    const [activeTab, setActiveTab] = useState<'menu' | 'approvals' | 'occurrences' | 'calendar' | 'messages' | 'attendance' | 'crm' | 'schedule' | 'access_control' | 'lost_found' | 'photographer_demands' | 'agenda_report' | 'announcements' | 'grade_report' | 'absence_report' | 'grade_entry'>('menu');
    const [quickEditTarget, setQuickEditTarget] = useState<{ student: Student; grade: any } | null>(null);
    const [showGradeEntryNotice, setShowGradeEntryNotice] = useState<boolean>(() => {
        if (coordinator.unit === 'all') return false;
        try {
            return localStorage.getItem(`hideCoordGradeEntryNotice_${coordinator.id}`) !== 'true';
        } catch {
            return true;
        }
    });
    const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string, name: string, title: string } | null>(null);

    // --- GRADE REPORT STATE ---
    const [reportGradeFilter, setReportGradeFilter] = useState('');
    const [reportClassFilter, setReportClassFilter] = useState('');
    const [reportShiftFilter, setReportShiftFilter] = useState('');
    const [reportBimesterFilter, setReportBimesterFilter] = useState<number>(academicSettings?.currentBimester || 1);
    const [reportStudents, setReportStudents] = useState<Student[]>([]);
    const [reportGrades, setReportGrades] = useState<GradeEntry[]>([]);
    const [reportLoading, setReportLoading] = useState(false);

    const handleFetchGradeReport = async () => {
        if (!reportGradeFilter || !reportClassFilter || !reportShiftFilter) {
            alert("Por favor, selecione Série, Turma e Turno.");
            return;
        }

        setReportLoading(true);
        try {
            const searchUnit = coordinator.unit === 'all' || coordinator.role === 'admin_geral' ? currentUnit : coordinator.unit;
            const searchYear = academicSettings?.year || new Date().getFullYear();

            // Fetch Students
            const studentsSnap = await db.collection('students')
                .where('unit', '==', searchUnit)
                .where('enrolledYears', 'array-contains', String(searchYear))
                .get();

            const allStudents = studentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
            
            const studentsList = allStudents.filter(s => {
                // REGRA DE STATUS: Apenas alunos CURSANDO ou ATIVO entram nos relatórios de notas
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

                if (s.situacao && s.situacao !== 'Ativo') return false;

                const sGrade = parseGradeLevel(s.gradeLevel || '').grade;
                const fGrade = parseGradeLevel(reportGradeFilter).grade;
                const sClass = normalizeClass(s.schoolClass);
                const fClass = normalizeClass(reportClassFilter);
                const sShift = normalizeShift(s.shift);
                const fShift = normalizeShift(reportShiftFilter);
                
                return sGrade === fGrade && sClass === fClass && sShift === fShift;
            });

            if (studentsList.length > 0) {
                // Fetch Grades
                const studentIds = studentsList.map(s => s.id);
                const chunkedIds = [];
                for (let i = 0; i < studentIds.length; i += 30) {
                    chunkedIds.push(studentIds.slice(i, i + 30));
                }

                let allGrades: GradeEntry[] = [];
                for (const ids of chunkedIds) {
                    const gradesSnap = await db.collection('grades')
                        .where('studentId', 'in', ids)
                        .get();
                    allGrades = [...allGrades, ...gradesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as GradeEntry))];
                }

                // IMPORTANT: Set data and loading state with a slight delay to avoid UI blocking
                setReportStudents(studentsList);
                setReportGrades(allGrades);
                
                setTimeout(() => {
                    setReportLoading(false);
                    const reportElement = document.getElementById('coordinator-grade-report');
                    if (reportElement) {
                        reportElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }, 100);
            } else {
                setReportStudents([]);
                setReportGrades([]);
                setReportLoading(false);
            }
        } catch (error) {
            console.error("Error fetching grade report data:", error);
            alert("Erro ao buscar dados do relatório.");
            setReportLoading(false);
        }
    };

    // --- ABSENCE REPORT STATE (reutiliza os filtros Série/Turma/Turno/Bimestre do relatório de notas) ---
    const [absenceStudents, setAbsenceStudents] = useState<Student[]>([]);
    const [absenceGrades, setAbsenceGrades] = useState<GradeEntry[]>([]);
    const [absenceAttendance, setAbsenceAttendance] = useState<AttendanceRecord[]>([]);
    const [absenceLoading, setAbsenceLoading] = useState(false);

    // --- DAILY ABSENCE REPORT STATE ---
    const [absenceReportSubTab, setAbsenceReportSubTab] = useState<'bimester' | 'daily'>('bimester');
    const [dailyReportDate, setDailyReportDate] = useState<string>(new Date().toLocaleDateString('en-CA'));
    const [dailyReportShift, setDailyReportShift] = useState<string>('all');
    const [dailyAbsentStudents, setDailyAbsentStudents] = useState<DailyAbsentStudent[]>([]);
    const [dailyReportLoading, setDailyReportLoading] = useState(false);
    const [dailyReportGenerated, setDailyReportGenerated] = useState(false);

    const handleFetchDailyAbsenceReport = async () => {
        if (!dailyReportDate) {
            alert("Por favor, selecione a data.");
            return;
        }

        setDailyReportLoading(true);
        try {
            const searchUnit = coordinator.unit === 'all' || coordinator.role === 'admin_geral' ? currentUnit : coordinator.unit;
            const searchYear = academicSettings?.year || new Date().getFullYear();

            // 1. Busca os registros de frequência da data na unidade
            const attSnap = await db.collection('attendance')
                .where('unit', '==', searchUnit)
                .where('date', '==', dailyReportDate)
                .get();

            const attendanceForDay = attSnap.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceRecord));

            // 2. Extrai faltas por aluno
            const studentAbsenceMap = new Map<string, {
                absences: Array<{
                    discipline: string;
                    disciplineLabel: string;
                    count: number;
                    isExcused?: boolean;
                    reason?: string;
                }>;
                total: number;
                hasExcused: boolean;
            }>();

            attendanceForDay.forEach(att => {
                if (!att.studentStatus) return;
                Object.entries(att.studentStatus).forEach(([studentId, status]) => {
                    if (status === AttendanceStatus.ABSENT) {
                        const count = att.studentAbsenceCount?.[studentId] !== undefined
                            ? att.studentAbsenceCount[studentId]
                            : (att.lessonCount || 1);
                        const isExcused = att.studentExcusedAbsences?.[studentId] === true;
                        const reason = att.studentExcusedReasons?.[studentId] || (isExcused ? 'Abonada' : undefined);
                        const discLabel = getSubjectShortLabel(att.discipline || '', academicSubjects);

                        const current = studentAbsenceMap.get(studentId) || { absences: [], total: 0, hasExcused: false };
                        current.absences.push({
                            discipline: att.discipline,
                            disciplineLabel: discLabel,
                            count,
                            isExcused,
                            reason
                        });
                        current.total += count;
                        if (isExcused) current.hasExcused = true;
                        studentAbsenceMap.set(studentId, current);
                    }
                });
            });

            const absentStudentIds = Array.from(studentAbsenceMap.keys());
            if (absentStudentIds.length === 0) {
                setDailyAbsentStudents([]);
                setDailyReportGenerated(true);
                return;
            }

            // 3. Busca dados cadastrais dos alunos da unidade
            const studentsSnap = await db.collection('students')
                .where('unit', '==', searchUnit)
                .where('enrolledYears', 'array-contains', String(searchYear))
                .get();

            const allUnitStudents = studentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
            const studentMap = new Map(allUnitStudents.map(s => [s.id, s]));

            // Fallback para IDs ausentes que não foram encontrados (ex: transferência de unidade)
            const missingIds = absentStudentIds.filter(id => !studentMap.has(id));
            if (missingIds.length > 0) {
                for (let i = 0; i < missingIds.length; i += 30) {
                    const chunk = missingIds.slice(i, i + 30);
                    const extraSnap = await db.collection('students').where('__name__', 'in', chunk).get();
                    extraSnap.docs.forEach(doc => studentMap.set(doc.id, { id: doc.id, ...doc.data() } as Student));
                }
            }

            // 4. Filtra por status, segmento do coordenador e turno
            const validStudents: Student[] = [];
            absentStudentIds.forEach(id => {
                const s = studentMap.get(id);
                if (!s) return;
                if (s.status && s.status !== 'CURSANDO' && s.status !== 'ATIVO') return;
                if (s.situacao && s.situacao !== 'Ativo') return;

                if (dailyReportShift !== 'all') {
                    if (normalizeShift(s.shift) !== normalizeShift(dailyReportShift)) return;
                }

                const isGeneralCoordinator = coordinator.role === 'admin_geral' || coordinator.role === 'GENERAL_COORDINATOR' || coordinator.unit === 'all';
                if (!isGeneralCoordinator && coordinator.segment) {
                    const studentSegment = parseGradeLevel(s.gradeLevel || '').level;
                    if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                        if (studentSegment !== 'Educação Infantil' && studentSegment !== 'Fundamental I') return;
                    } else if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                        if (studentSegment !== 'Fundamental II' && studentSegment !== 'Ensino Médio') return;
                    }
                }
                validStudents.push(s);
            });

            // 5. Mapeia a ordem das séries
            const gradeOrderMap = new Map<string, number>();
            academicGrades.forEach(g => {
                const gName = (g.name || (g as any).label || '').toLowerCase().trim();
                gradeOrderMap.set(gName, g.order);
                gradeOrderMap.set(g.id.toLowerCase().trim(), g.order);
            });

            const dailyList: DailyAbsentStudent[] = validStudents.map(s => {
                const absenceInfo = studentAbsenceMap.get(s.id)!;
                const parsedGrade = parseGradeLevel(s.gradeLevel || '').grade.toLowerCase().trim();
                const rawGrade = (s.gradeLevel || '').toLowerCase().trim();
                const order = gradeOrderMap.get(rawGrade) ?? gradeOrderMap.get(parsedGrade) ?? 999;

                return {
                    studentId: s.id,
                    code: s.code || '',
                    name: s.name || '',
                    gradeLevel: s.gradeLevel || '',
                    schoolClass: s.schoolClass || '',
                    shift: SHIFT_LABELS[s.shift as SchoolShift] || s.shift || '',
                    orderIndex: order,
                    absences: absenceInfo.absences,
                    totalAbsences: absenceInfo.total,
                    hasExcused: absenceInfo.hasExcused
                };
            });

            // 6. Ordena estritamente pela Série (ordem curricular), Turma e Nome
            dailyList.sort((a, b) => {
                if ((a.orderIndex ?? 999) !== (b.orderIndex ?? 999)) {
                    return (a.orderIndex ?? 999) - (b.orderIndex ?? 999);
                }
                const gradeCompare = a.gradeLevel.localeCompare(b.gradeLevel);
                if (gradeCompare !== 0) return gradeCompare;

                const classCompare = a.schoolClass.localeCompare(b.schoolClass);
                if (classCompare !== 0) return classCompare;

                return a.name.localeCompare(b.name);
            });

            setDailyAbsentStudents(dailyList);
            setDailyReportGenerated(true);
        } catch (error) {
            console.error("Error fetching daily absence report:", error);
            alert("Erro ao buscar dados do relatório diário de faltas.");
        } finally {
            setDailyReportLoading(false);
        }
    };

    const handleFetchAbsenceReport = async () => {
        if (!reportGradeFilter || !reportClassFilter || !reportShiftFilter) {
            alert("Por favor, selecione Série, Turma e Turno.");
            return;
        }

        setAbsenceLoading(true);
        try {
            const searchUnit = coordinator.unit === 'all' || coordinator.role === 'admin_geral' ? currentUnit : coordinator.unit;
            const searchYear = academicSettings?.year || new Date().getFullYear();

            const studentsSnap = await db.collection('students')
                .where('unit', '==', searchUnit)
                .where('enrolledYears', 'array-contains', String(searchYear))
                .get();

            const studentsList = studentsSnap.docs
                .map(doc => ({ id: doc.id, ...doc.data() } as Student))
                .filter(s => {
                    if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;
                    if (s.situacao && s.situacao !== 'Ativo') return false;
                    return parseGradeLevel(s.gradeLevel || '').grade === parseGradeLevel(reportGradeFilter).grade
                        && normalizeClass(s.schoolClass) === normalizeClass(reportClassFilter)
                        && normalizeShift(s.shift) === normalizeShift(reportShiftFilter);
                });

            if (studentsList.length === 0) {
                setAbsenceStudents([]);
                setAbsenceGrades([]);
                setAbsenceAttendance([]);
                return;
            }

            const studentIds = studentsList.map(s => s.id);
            let allGrades: GradeEntry[] = [];
            for (let i = 0; i < studentIds.length; i += 30) {
                const gradesSnap = await db.collection('grades').where('studentId', 'in', studentIds.slice(i, i + 30)).get();
                allGrades = [...allGrades, ...gradesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as GradeEntry))];
            }

            // Frequência: inclui unidades anteriores do histórico de matrícula (mesmo critério do boletim)
            const targetUnits = new Set<string>([searchUnit]);
            studentsList.forEach((s: any) => {
                if (s.unit) targetUnits.add(s.unit);
                if (Array.isArray(s.enrollmentHistory)) s.enrollmentHistory.forEach((h: any) => { if (h.unit) targetUnits.add(h.unit); });
            });
            const attSnap = await db.collection('attendance').where('unit', 'in', Array.from(targetUnits)).get();
            const studentIdSet = new Set(studentIds);
            const allAttendance = attSnap.docs
                .map(d => ({ id: d.id, ...d.data() } as AttendanceRecord))
                .filter(att => att.studentStatus && Object.keys(att.studentStatus).some(id => studentIdSet.has(id)));

            setAbsenceStudents(studentsList);
            setAbsenceGrades(allGrades);
            setAbsenceAttendance(allAttendance);
        } catch (error) {
            console.error("Error fetching absence report data:", error);
            alert("Erro ao buscar dados do relatório de faltas.");
        } finally {
            setAbsenceLoading(false);
        }
    };
    const TabTypes = ['classes', 'students', 'occurrences', 'attendance', 'lost_found', 'messages', 'releases', 'crm', 'calendar', 'photographer_demands', 'agenda_report'] as const;
    // --- SCHEDULE STATE ---
    const [scheduleGrade, setScheduleGrade] = useState('');
    const [scheduleClass, setScheduleClass] = useState('');
    const [scheduleShift, setScheduleShift] = useState('');

    const [attendanceSubTab, setAttendanceSubTab] = useState<'record' | 'report' | 'licenses'>('record');
    const [attPhotoModal, setAttPhotoModal] = useState<{isOpen: boolean, url: string, name: string}>({isOpen: false, url: '', name: ''});
    // --- LICENSES TAB STATES ---
    const [licenseFilters, setLicenseFilters] = useState({
        level: '',
        grade: '',
        class: '',
        shift: (coordinator.shift && coordinator.shift !== 'all') ? coordinator.shift : ''
    });
    const [licenseStudents, setLicenseStudents] = useState<any[]>([]);
    const [licenseStudentSearchTerm, setLicenseStudentSearchTerm] = useState('');
    const [licenseLoading, setLicenseLoading] = useState(false);
    const [initialShowLicenseModal, setInitialShowLicenseModal] = useState(false);
    const [onlyLicenseModal, setOnlyLicenseModal] = useState(false);
    const [licensePhotoModal, setLicensePhotoModal] = useState<{isOpen: boolean, url: string, name: string}>({isOpen: false, url: '', name: ''});
    const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth() + 1);
    const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());
    const [reportType, setReportType] = useState<'monthly' | 'bimester' | 'daily'>('monthly');
    const [reportBimester, setReportBimester] = useState<number>(academicSettings?.currentBimester || 1);
    const [reportDailyDate, setReportDailyDate] = useState<string>(new Date().toLocaleDateString('en-CA'));
    const [reportSearch, setReportSearch] = useState<string>('');
    const [attendanceReportData, setAttendanceReportData] = useState<Array<{
        teacherId: string;
        teacherName: string;
        assignments: any[];
        performedCount: number;
        expectedCount: number;
        statusColor: 'green' | 'yellow' | 'red';
    }>>([]);
    const [loadingReport, setLoadingReport] = useState<boolean>(false);
    // --- OCCURRENCE HISTORY STATE ---
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [historyOccurrences, setHistoryOccurrences] = useState<Occurrence[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    // --- DIALOG STATE ---
    const [dialogConfig, setDialogConfig] = useState<{
        isOpen: boolean;
        type: 'alert' | 'confirm';
        title: string;
        message: string;
        image?: string;
        onConfirm?: () => void;
        variant?: 'success' | 'danger' | 'warning' | 'info';
    }>({ isOpen: false, type: 'alert', title: '', message: '' });

    const showDialog = (config: Omit<typeof dialogConfig, 'isOpen'>) => {
        setDialogConfig({ ...config, isOpen: true });
    };

    const closeDialog = () => setDialogConfig(prev => ({ ...prev, isOpen: false }));

    // --- CRM / ATENDIMENTOS STATE ---
    const [crmAttendances, setCrmAttendances] = useState<PedagogicalAttendance[]>([]);
    const [crmLoading, setCrmLoading] = useState(false);
    const [crmSearch, setCrmSearch] = useState('');
    const [crmStatusFilter, setCrmStatusFilter] = useState<'all' | 'Pendente' | 'Concluído'>('all');
    const [isCrmModalOpen, setIsCrmModalOpen] = useState(false);
    const [crmForm, setCrmForm] = useState<Partial<PedagogicalAttendance>>({
        date: new Date().toISOString().split('T')[0],
        status: 'Pendente',
        topic: '',
        agreements: '',
        followUpDate: ''
    });
    const [crmSelectedStudent, setCrmSelectedStudent] = useState<Student | null>(null);
    const [crmStudentSearch, setCrmStudentSearch] = useState('');
    const [crmMatchingStudents, setCrmMatchingStudents] = useState<Student[]>([]);

    // --- ACCESS CONTROL STATE ---
    const [accessRecords, setAccessRecords] = useState<any[]>([]);
    const [accessLoading, setAccessLoading] = useState(false);
    const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);
    const [accessForm, setAccessForm] = useState({
        type: 'Saída Antecipada' as 'Entrada Tardia' | 'Saída Antecipada',
        reason: '',
        authorizer: '',
        authorizerRelation: 'Pai',
        hasProof: false
    });
    const [accessSelectedStudent, setAccessSelectedStudent] = useState<Student | null>(null);
    const [accessStudentSearch, setAccessStudentSearch] = useState('');
    const [accessListSearch, setAccessListSearch] = useState('');
    const [accessFilteredStudents, setAccessFilteredStudents] = useState<Student[]>([]);

    // Calendar logic is now handled via props

    // Dynamic Listener for Messages
    useEffect(() => {
        if (!currentUnit) return;

        const unsubscribe = db.collection('schoolMessages')
            .where('unit', '==', currentUnit)
            .where('recipient', '==', MessageRecipient.COORDINATION)
            .orderBy('timestamp', 'desc')
            .onSnapshot(snapshot => {
                let msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SchoolMessage));

                // Client-side sort to be resilient to missing composite indexes
                msgs.sort((a, b) => {
                    const timeA = new Date(a.timestamp || 0).getTime();
                    const timeB = new Date(b.timestamp || 0).getTime();
                    return timeB - timeA;
                });

                // Client-side filter for specific coordinator messages if using the [PARA: Name] pattern
                const filteredMsgs = msgs.filter(m => {
                    // General Coordinator sees all coordination messages
                    if (coordinator.unit === 'all' || coordinator.role === 'admin_geral' || coordinator.role === 'GENERAL_COORDINATOR') {
                        return true;
                    }
                    if (m.content.startsWith('[PARA:')) {
                        return m.content.includes(`[PARA: ${coordinator.name?.trim()}]`);
                    }
                    return true; // General coordination messages
                });

                setMessages(filteredMsgs);
            }, error => {
                console.error("Error listening to messages:", error);
            });

        return () => unsubscribe();
    }, [activeTab, currentUnit, coordinator.name]);

    const handlePrintCalendar = () => {
        generateSchoolCalendar(calendarEvents, academicSettings, currentUnit);
    };
    const [historyFilterTerm, setHistoryFilterTerm] = useState('');
    const [historyFilterMonth, setHistoryFilterMonth] = useState((new Date().getMonth() + 1).toString());
    const [historyFilterCategory, setHistoryFilterCategory] = useState('');
    const [studentSearchTerm, setStudentSearchTerm] = useState(''); // NEW: Search for students in occurrence modal
    const [expandedOccurrences, setExpandedOccurrences] = useState<Record<string, boolean>>({});

    // --- DYNAMIC DATA LISTENERS FOR GENERAL COORDINATOR ---
    useEffect(() => {
        if (coordinator.unit !== 'all' || !currentUnit) return;

        const ubs = [
            db.collection('announcements').where('unit', 'in', [currentUnit, 'all']).onSnapshot(s => setLocalAnnouncements(s.docs.map(d => ({ id: d.id, ...d.data() } as Announcement)))),
            db.collection('calendar_events').where('units', 'array-contains-any', [currentUnit, 'all']).onSnapshot(s => setLocalCalendarEvents(s.docs.map(d => ({ id: d.id, ...d.data() } as CalendarEvent)))),
            db.collection('class_schedules').where('schoolId', '==', currentUnit).onSnapshot(s => setLocalClassSchedules(s.docs.map(d => ({ id: d.id, ...d.data() } as ClassSchedule)))),
            db.collection('tickets_pedagogicos').where('unit', '==', currentUnit).onSnapshot(s => setLocalTickets(s.docs.map(d => ({ id: d.id, ...d.data() } as Ticket))))
        ];
        return () => ubs.forEach(u => u());
    }, [currentUnit, coordinator.unit]);

    const isYearFinished = useMemo(() => {
        if (!academicSettings?.bimesters) return false;
        const b4 = academicSettings.bimesters.find((b: any) => b.number === 4);
        if (!b4) return false;
        const today = new Date().toLocaleDateString('en-CA');
        return today > b4.endDate;
    }, [academicSettings]);

    const [pendingGradesStudents, setPendingGradesStudents] = useState<any[]>([]);
    const [pendingGradesMap, setPendingGradesMap] = useState<Record<string, CoordinationGradeEntry[]>>({});
    const [allStudentGradesMap, setAllStudentGradesMap] = useState<Record<string, CoordinationGradeEntry[]>>({}); // NEW: Holds ALL grades for frequency calc
    // Ref-based selection store — keeps selection state WITHOUT causing re-renders
    const gradeSelectionRef = useRef<GradeSelStore>({
        state: {},
        checkboxSetters: new Map(),
        selectAllSetters: new Map(),
        footerSetters: new Map(),
    });

    // --- LOST AND FOUND REAL-TIME BADGE ---
    const { items: lostFoundItems } = useLostAndFound(currentUnit as SchoolUnit);
    const claimedCount = useMemo(() => lostFoundItems.filter(item => item.status === 'claimed').length, [lostFoundItems]);
    const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]); // Added for frequency calc

    // --- MESSAGES STATE ---
    const [messages, setMessages] = useState<SchoolMessage[]>([]);
    const [messageFilter, setMessageFilter] = useState<'all' | 'new' | 'read'>('all');
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [replyText, setReplyText] = useState('');
    const [isSendingReply, setIsSendingReply] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);

    // NEW: Student Profiles Cache for Messages
    const [studentProfiles, setStudentProfiles] = useState<Record<string, Student>>({});

    // Effect to fetch student profiles for messages
    useEffect(() => {
        const fetchStudentProfiles = async () => {
            const uniqueStudentIds = Array.from(new Set(messages.map(m => m.studentId)));
            const missingIds = uniqueStudentIds.filter(id => !studentProfiles[id]);

            if (missingIds.length === 0) return;

            const newProfiles: Record<string, Student> = {};

            await Promise.all(missingIds.map(async (id) => {
                try {
                    const doc = await db.collection('students').doc(id).get();
                    if (doc.exists) {
                        newProfiles[id] = { id: doc.id, ...doc.data() } as Student;
                    }
                } catch (err) {
                    console.error(`Error fetching student profile ${id}:`, err);
                }
            }));

            setStudentProfiles(prev => ({ ...prev, ...newProfiles }));
        };

        if (messages.length > 0) {
            fetchStudentProfiles();
        }
    }, [messages]);

    const filteredMessages = useMemo(() => {
        return messages.filter(msg => {
            // 1. Status Filter
            if (messageFilter === 'new' && msg.status !== 'new') return false;
            if (messageFilter === 'read' && msg.status === 'new') return false;

            // 2. Shift Filter (if coordinator has a specific shift)
            if (coordinator.shift && coordinator.shift !== 'all') {
                const student = studentProfiles[msg.studentId];
                if (student && student.shift !== coordinator.shift) return false;
            }

            return true;
        });
    }, [messages, messageFilter, coordinator.shift, studentProfiles]);



    // --- COMPUTED ---
    const uniqueClasses = useMemo(() => {
        const classes = new Set<string>();
        pendingGradesStudents.forEach(s => {
            if (s.schoolClass) classes.add(s.schoolClass);
        });
        return Array.from(classes).sort(); // Sorted alphabetically
    }, [pendingGradesStudents]);

    const uniqueGrades = useMemo(() => {
        const grades = new Set<string>();
        pendingGradesStudents.forEach(s => {
            if (s.gradeLevel) grades.add(s.gradeLevel);
        });
        return Array.from(grades).sort(); // Sorted alphabetically
    }, [pendingGradesStudents]);

    const uniqueShifts = useMemo(() => {
        const shifts = new Set<string>();
        pendingGradesStudents.forEach(s => {
            if (s.shift) shifts.add(s.shift);
        });
        return Array.from(shifts).sort();
    }, [pendingGradesStudents]);

    const uniqueSubjects = useMemo(() => {
        const subjects = new Set<string>();
        (Object.values(pendingGradesMap) as CoordinationGradeEntry[][]).forEach(grades => {
            grades.forEach(g => subjects.add(g.subject));
        });
        return Array.from(subjects).sort();
    }, [pendingGradesMap]);



    // Index attendance by student once (avoids O(students x records) filtering on every render)
    const attendanceByStudent = useMemo(() => {
        const idx: Record<string, AttendanceRecord[]> = {};
        (attendanceRecords || []).forEach(att => {
            if (!att.studentStatus) return;
            Object.keys(att.studentStatus).forEach(sid => {
                if (!att.studentStatus[sid]) return;
                (idx[sid] || (idx[sid] = [])).push(att);
            });
        });
        return idx;
    }, [attendanceRecords]);

    const approvalsMaxDataBim = useMemo(() => {
        const currentYear = new Date().getFullYear();
        return (attendanceRecords || []).reduce((max, record) => {
            const rYear = record?.date ? parseInt(record.date.split('-')[0], 10) : 0;
            if (rYear !== currentYear) return max;
            const b = getDynamicBimester(record.date, academicSettings);
            return b > max ? b : max;
        }, 1);
    }, [attendanceRecords, academicSettings]);

    const filteredDisplayStudents = useMemo(() => {
        return pendingGradesStudents.filter(s => {
            const matchesClass = quickClassFilter === 'all' || s.schoolClass === quickClassFilter;
            const matchesGrade = quickGradeFilter === 'all' || s.gradeLevel === quickGradeFilter;
            const matchesShift = quickShiftFilter === 'all' || s.shift === quickShiftFilter;

            const studentGrades = pendingGradesMap[s.id] || [];

            // Bimester Filter Logic: Is there a pendency in the SELECTED bimester (or Prova Final) for this student?
            const matchesBimester = quickBimesterFilter === 'all' || studentGrades.some(g => {
                const isRecFinalPending = g.recuperacaoFinal !== null && g.recuperacaoFinal !== undefined && g.recuperacaoFinalApproved !== true;
                if (quickBimesterFilter === 'final') return isRecFinalPending;
                const bKey = `bimester${quickBimesterFilter}` as keyof typeof g.bimesters;
                const b = g.bimesters[bKey];
                const bimesterPending = !!(b && (
                    (b.nota !== null && b.isNotaApproved !== true) ||
                    (b.recuperacao !== null && b.isRecuperacaoApproved !== true)
                ));
                // Include pending Prova Final when filtering 4th bimester
                return bimesterPending || (Number(quickBimesterFilter) === 4 && isRecFinalPending);
            });

            const matchesSubject = quickSubjectFilter === 'all' || studentGrades.some(g => g.subject === quickSubjectFilter);

            return matchesClass && matchesGrade && matchesShift && matchesSubject && matchesBimester;
        });
    }, [pendingGradesStudents, quickClassFilter, quickGradeFilter, quickShiftFilter, quickSubjectFilter, quickBimesterFilter, pendingGradesMap]);

    // Progressive rendering: only mount a few heavy student tables at a time
    const STUDENTS_PAGE_SIZE = 8;
    const [visibleStudentsCount, setVisibleStudentsCount] = useState(STUDENTS_PAGE_SIZE);
    useEffect(() => {
        setVisibleStudentsCount(STUDENTS_PAGE_SIZE);
    }, [pendingGradesStudents, quickClassFilter, quickGradeFilter, quickShiftFilter, quickSubjectFilter, quickBimesterFilter]);

    const [teachersMap, setTeachersMap] = useState<Record<string, string>>({}); // ID -> Name
    const [subjectTeacherMap, setSubjectTeacherMap] = useState<Record<string, string>>({}); // "subjectId::gradeLevel" -> nome do professor atual
    const [loading, setLoading] = useState(false);

    // --- OCCURRENCE MODAL STATE ---
    const [isOccModalOpen, setIsOccModalOpen] = useState(false);
    const [occStep, setOccStep] = useState<'filters' | 'select_student' | 'form'>('filters');
    const [occFilters, setOccFilters] = useState({
        level: '',
        grade: '',
        class: '',
        shift: (coordinator.shift && coordinator.shift !== 'all') ? coordinator.shift : ''
    });
    const [occStudents, setOccStudents] = useState<any[]>([]);
    const [selectedOccStudent, setSelectedOccStudent] = useState<any | null>(null);
    const [occData, setOccData] = useState<Partial<Occurrence>>({
        category: OccurrenceCategory.PEDAGOGICAL,
        date: new Date().toLocaleDateString('en-CA'),
        title: '',
        description: ''
    });
    const [isSavingOcc, setIsSavingOcc] = useState(false);

    // --- ATTENDANCE MANAGEMENT STATE (NEW) ---
    const [attDate, setAttDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [attGrade, setAttGrade] = useState('');
    const [attClass, setAttClass] = useState<SchoolClass>(SchoolClass.A);
    const [attShift, setAttShift] = useState<string>('');
    const [attSubject, setAttSubject] = useState<string>('');
    const [attStudents, setAttStudents] = useState<Student[]>([]);
    const [attStatuses, setAttStatuses] = useState<Record<string, AttendanceStatus>>({});
    const [attExcusedStatuses, setAttExcusedStatuses] = useState<Record<string, boolean>>({});
    const [attExcusedReasons, setAttExcusedReasons] = useState<Record<string, string>>({});
    const [attLessonCount, setAttLessonCount] = useState<number>(1);
    const [attAbsenceOverrides, setAttAbsenceOverrides] = useState<Record<string, number>>({});
    const [attLoading, setAttLoading] = useState(false);
    const [attSaving, setAttSaving] = useState(false);
    const [attLoadedRecord, setAttLoadedRecord] = useState<AttendanceRecord | null>(null);
    const [attFilterBimester, setAttFilterBimester] = useState<number>(1);

    // Sync Bimester Filter for Attendance Sheet
    useEffect(() => {
        if (attDate) {
            setAttFilterBimester(getDynamicBimester(attDate, academicSettings));
        }
    }, [attDate, academicSettings]);

    const attAbsenceData = useMemo(() => {
        if (attStudents.length === 0) return {} as Record<string, { bimester: any, year: number }>;
        const currentYear = academicSettings?.year || new Date().getFullYear();
        const studentAbsences: Record<string, { bimester: any, year: number }> = {};

        for (const student of attStudents) {
            const breakdown = getAttendanceBreakdown(attendanceRecords, student.id, attSubject, currentYear, academicSettings);
            const yearAbsences = Object.values(breakdown).reduce((acc, curr) => acc + curr.count, 0);

            studentAbsences[student.id] = {
                bimester: breakdown,
                year: yearAbsences,
            };
        }
        return studentAbsences;
    }, [attStudents, attendanceRecords, attSubject, academicSettings]);

    // Sync Attendance Shift with Coordinator Shift
    useEffect(() => {
        if (coordinator.shift && coordinator.shift !== 'all') {
            setAttShift(coordinator.shift);
        }
    }, [coordinator.shift]);


    // --- CALENDAR MANAGEMENT STATE ---



    // --- HELPER ---
    const formatGrade = (val: number | null | undefined) => (val !== null && val !== undefined && val !== -1) ? val.toFixed(1) : '-';
    const formatWorkload = (hours: number | null | undefined) => {
        if (hours === 0 || hours === null || hours === undefined) return '-';
        const rounded = Math.round(hours * 10) / 10;
        return `${rounded.toString().replace('.', ',')} h`;
    };



    // --- FETCH DATA ---
    const handleFetchPendingGrades = async () => {
        if (!currentUnit) return;
        setLoading(true);
        try {
            // 0. Fetch Teachers for this unit (to ensure names are available)
            const teachersSnap = await db.collection('teachers').where('unit', '==', currentUnit).get();
            const tMap: Record<string, string> = {};
            const sMap: Record<string, string> = {};
            teachersSnap.docs.forEach(doc => {
                const t = doc.data();
                tMap[doc.id] = t.name;
                // Monta mapa pelo cadastro atual do professor: subjects[] + gradeLevels[]
                // Estes são os campos que o formulário de cadastro realmente preenche
                (t.gradeIds || []).forEach((gId: string) => {
                    (t.subjects || []).forEach((subj: string) => {
                        sMap[`${subj}::${gId}`] = t.name;
                    });
                });
                // Também indexa por gradeLevels[] como fallback
                (t.gradeLevels || []).forEach((gl: string) => {
                    (t.subjects || []).forEach((subj: string) => {
                        const key = `${subj}::${gl}`;
                        if (!sMap[key]) sMap[key] = t.name;
                    });
                });
            });
            setTeachersMap(tMap);
            setSubjectTeacherMap(sMap);
            // Use academicSettings.year or fallback to current system year
            const searchYear = academicSettings?.year || new Date().getFullYear();

            let studentsQuery = db.collection('students')
                .where('unit', '==', currentUnit)
                .where('enrolledYears', 'array-contains', String(searchYear));

            const studentsSnap = await studentsQuery.get();
            let studentsData = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

            // 1. Filter by Shift (if applicable)
            if (coordinator.shift && coordinator.shift !== 'all') {
                studentsData = studentsData.filter((s: any) => s.shift === coordinator.shift);
            }

            if (studentsData.length === 0) {
                setPendingGradesStudents([]);
                setPendingGradesMap({});
                setLoading(false);
                return;
            }

            // 1.5 Filter Students by Segment (Performance Optimization)
            const filteredStudents = studentsData.filter((student: any) => {
                if (!coordinator.segment || coordinator.segment === CoordinationSegment.GERAL) return true; // View all

                // Robust Segment Resolution (Handles both gradeId and legacy gradeLevel strings)
                const parsed = parseGradeLevel(student.gradeId || student.gradeLevel);
                const segmentId = parsed.segmentId;

                if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                    return segmentId === 'seg_infantil' || segmentId === 'seg_fund_1';
                }
                if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                    return segmentId === 'seg_fund_2' || segmentId === 'seg_medio';
                }
                // Fallback for other specific segments
                return segmentId === coordinator.segment;
            });

            // 2. Fetch Grades for RELEVANT students only
            // Process in chunks of 10 for 'in' query.
            const studentIds = filteredStudents.map((s: any) => s.id);
            const chunks = [];
            for (let i = 0; i < studentIds.length; i += 10) {
                chunks.push(studentIds.slice(i, i + 10));
            }

            const allGrades: CoordinationGradeEntry[] = [];

            // Attendance units (computed up-front so the fetch runs in parallel with grades)
            const targetUnits = new Set<string>([currentUnit]);
            filteredStudents.forEach((s: any) => {
                if (s.unit) targetUnits.add(s.unit);
                if (s.enrollmentHistory && Array.isArray(s.enrollmentHistory)) {
                    s.enrollmentHistory.forEach((h: any) => {
                        if (h.unit) targetUnits.add(h.unit);
                    });
                }
            });
            const attendancePromise = db.collection('attendance')
                .where('unit', 'in', Array.from(targetUnits))
                .get();

            // Optimized: Parallel Fetching
            await Promise.all(chunks.map(async (chunk) => {
                try {
                    const q = db.collection('grades').where('studentId', 'in', chunk);
                    const snap = await q.get();
                    snap.docs.forEach(d => allGrades.push({ id: d.id, ...d.data() } as CoordinationGradeEntry));
                } catch (err) {
                    console.error("Error fetching chunk", err);
                }
            }));

            // 3. Filter for PENDING items
            // Pending means: Any bimester isApproved !== true (catch undefined/null as pending)
            const pendingMap: Record<string, CoordinationGradeEntry[]> = {};
            const fullMap: Record<string, CoordinationGradeEntry[]> = {}; // Store ALL grades per student
            const studentsWithPending: Set<string> = new Set();

            allGrades.forEach(grade => {
                // Populate full map for frequency calculation
                if (!fullMap[grade.studentId]) fullMap[grade.studentId] = [];
                fullMap[grade.studentId].push(grade);

                // Defensive check for bimesters
                if (!grade.bimesters) return;

                // YEAR FILTER (Client-side)
                // Use type assertion to avoid TS error if interface is outdated, but rely on lastUpdated
                const gradeYear = (grade as any).year || (grade.lastUpdated ? new Date(grade.lastUpdated).getFullYear() : null);
                // If we have a year and it doesn't match, skip. (If unknown, we might include or exclude. Excluding to be safe for "current year" req)
                if (gradeYear && gradeYear !== searchYear) {
                    return;
                }

                const hasPending = Object.values(grade.bimesters).some((b: any) =>
                    // Only pending if there's a numerical grade (nota or recuperacao) not yet approved
                    (b.nota !== null && b.nota !== undefined && b.isNotaApproved !== true) ||
                    (b.recuperacao !== null && b.recuperacao !== undefined && b.isRecuperacaoApproved !== true)
                ) || (grade.recuperacaoFinal !== null && grade.recuperacaoFinal !== undefined && grade.recuperacaoFinalApproved !== true);

                if (hasPending) {
                    if (!pendingMap[grade.studentId]) pendingMap[grade.studentId] = [];
                    pendingMap[grade.studentId].push(grade);
                    studentsWithPending.add(grade.studentId);
                }
            });

            // 4. Attendance (fetch started in parallel with grades above)
            const allAttendance: AttendanceRecord[] = [];
            const attSnap = await attendancePromise;
            attSnap.docs.forEach(d => allAttendance.push({ id: d.id, ...d.data() } as AttendanceRecord));
            setAttendanceRecords(allAttendance);

            const pendingFound = studentsData.filter((s: any) => studentsWithPending.has(s.id));
            setPendingGradesStudents(pendingFound);
            setPendingGradesMap(pendingMap);
            setAllStudentGradesMap(fullMap);

        } catch (error) {
            console.error("Error fetching data:", error);
            alert("Erro ao buscar dados.");
        } finally {
            setLoading(false);
        }
    };

    const handleApproveGrade = async (grade: CoordinationGradeEntry) => {
        const subjectName = academicSubjects?.find(s => s.id === grade.subject)?.name || SUBJECT_LABELS[grade.subject as keyof typeof SUBJECT_LABELS] || grade.subject;
        if (!window.confirm(`Confirma a aprovação das notas de ${subjectName}?`)) return;

        try {
            const updatedBimesters = { ...grade.bimesters };
            Object.keys(updatedBimesters).forEach((key) => {
                const k = key as keyof typeof updatedBimesters;
                updatedBimesters[k] = { ...updatedBimesters[k] }; // Clone
                if (updatedBimesters[k].isApproved === false) updatedBimesters[k].isApproved = true;
                if (updatedBimesters[k].isNotaApproved === false) updatedBimesters[k].isNotaApproved = true;
                if (updatedBimesters[k].isRecuperacaoApproved === false) updatedBimesters[k].isRecuperacaoApproved = true;
            });

            // Force approval of final recovery if it was pending or undefined
            const updatedRecFinalApproved = true;

            // SANITIZE PAYLOAD: Recursively remove undefined values to prevent Firestore crash
            const sanitizeUndefined = (obj: any): any => {
                return JSON.parse(JSON.stringify(obj));
            };

            const payload = sanitizeUndefined({
                bimesters: updatedBimesters,
                recuperacaoFinalApproved: updatedRecFinalApproved
            });

            await db.collection('grades').doc(grade.id).update(payload);

            // Create notification for teacher if teacherId exists
            console.log('[CoordinatorDashboard] Aprovação de nota:', {
                gradeId: grade.id,
                subject: grade.subject,
                studentId: grade.studentId,
                teacherId: grade.teacherId,
                hasOnCreateNotification: !!onCreateNotification
            });

            if (onCreateNotification) {
                const student = pendingGradesStudents.find((s: any) => s.id === grade.studentId);
                const studentName = student?.name || 'o aluno';

                try {
                    const subjectName = academicSubjects?.find(s => s.id === grade.subject)?.name || grade.subject;

                    // 1. Notify Student (Always)
                    await onCreateNotification(
                        'Nota Aprovada',
                        `Sua nota de ${subjectName} foi aprovada pela coordenação.`,
                        grade.studentId,
                        undefined
                    );

                    // 2. Notify Teacher (If exists)
                    if (grade.teacherId) {
                        console.log('[CoordinatorDashboard] Criando notificação para professor:', {
                            teacherId: grade.teacherId,
                            studentName,
                            subject: subjectName
                        });

                        await onCreateNotification(
                            'Nota Aprovada',
                            `Sua nota de ${subjectName} para ${studentName} foi aprovada pela coordenação.`,
                            undefined,
                            grade.teacherId
                        );
                        console.log('[CoordinatorDashboard] Notificações criadas com sucesso!');
                    } else {
                        console.warn('[CoordinatorDashboard] Nota sem teacherId - notificação prof. não enviada.');
                    }
                } catch (error) {
                    console.error('[CoordinatorDashboard] Erro ao criar notificação:', error);
                }
            }

            // Update UI
            setPendingGradesMap(prev => {
                const studentGrades = prev[grade.studentId] || [];
                const newStudentGrades = studentGrades.filter(g => g.id !== grade.id);

                if (newStudentGrades.length === 0) {
                    setPendingGradesStudents(prevS => prevS.filter(s => s.id !== grade.studentId));
                }
                return { ...prev, [grade.studentId]: newStudentGrades };
            });

            alert("Aprovado com sucesso!");

        } catch (error: any) {
            console.error("Erro detalhado:", error);
            alert(`Erro ao aprovar: ${error.message || 'Erro desconhecido'}`);
        }
    };

    const handleToggleGradeSelection = useCallback((studentId: string, gradeId: string) => {
        const store = gradeSelectionRef.current;
        const current = new Set(store.state[studentId] || []);
        const wasSelected = current.has(gradeId);
        if (wasSelected) current.delete(gradeId); else current.add(gradeId);
        store.state = { ...store.state, [studentId]: current };
        // Notify only the toggled checkbox
        store.checkboxSetters.get(`${studentId}::${gradeId}`)?.(!wasSelected);
        // Update footer count
        store.footerSetters.get(studentId)?.(current.size);
        // Update select-all state for this student
        const allGradeIds = [...store.checkboxSetters.keys()]
            .filter(k => k.startsWith(`${studentId}::`))
            .map(k => k.split('::')[1]);
        const allSelected = allGradeIds.length > 0 && allGradeIds.every(id => current.has(id));
        store.selectAllSetters.get(studentId)?.(allSelected);
    }, []);

    const handleToggleSelectAll = useCallback((studentId: string, gradeIds: string[]) => {
        const store = gradeSelectionRef.current;
        const current = store.state[studentId] || new Set<string>();
        const allSelected = gradeIds.every(id => current.has(id));
        const newSet = allSelected ? new Set<string>() : new Set(gradeIds);
        store.state = { ...store.state, [studentId]: newSet };
        // Notify all individual checkboxes for this student
        gradeIds.forEach(gid => {
            store.checkboxSetters.get(`${studentId}::${gid}`)?.(!allSelected);
        });
        store.selectAllSetters.get(studentId)?.(!allSelected);
        store.footerSetters.get(studentId)?.(allSelected ? 0 : gradeIds.length);
    }, []);

    const handleApproveSelected = useCallback(async (studentId: string) => {
        const store = gradeSelectionRef.current;
        const selected = store.state[studentId];
        if (!selected || selected.size === 0) {
            alert('Selecione ao menos uma disciplina para aprovar.');
            return;
        }
        const gradesToApprove = (pendingGradesMap[studentId] || []).filter(g => selected.has(g.id));
        if (gradesToApprove.length === 0) return;
        if (!window.confirm(`Confirma a aprovação de ${gradesToApprove.length} disciplina(s) selecionada(s)?`)) return;

        setLoading(true);
        try {
            for (const grade of gradesToApprove) {
                const updatedBimesters = { ...grade.bimesters };
                Object.keys(updatedBimesters).forEach((key) => {
                    const k = key as keyof typeof updatedBimesters;
                    updatedBimesters[k] = { ...updatedBimesters[k] };
                    if (updatedBimesters[k].isApproved === false) updatedBimesters[k].isApproved = true;
                    if (updatedBimesters[k].isNotaApproved === false) updatedBimesters[k].isNotaApproved = true;
                    if (updatedBimesters[k].isRecuperacaoApproved === false) updatedBimesters[k].isRecuperacaoApproved = true;
                });
                const sanitizeUndefined = (obj: any): any => JSON.parse(JSON.stringify(obj));
                const payload = sanitizeUndefined({ bimesters: updatedBimesters, recuperacaoFinalApproved: true });
                await db.collection('grades').doc(grade.id).update(payload);

                if (onCreateNotification) {
                    const student = pendingGradesStudents.find((s: any) => s.id === grade.studentId);
                    const studentName = student?.name || 'o aluno';
                    const subjectName = academicSubjects?.find(s => s.id === grade.subject)?.name || grade.subject;
                    try {
                        await onCreateNotification('Nota Aprovada', `Sua nota de ${subjectName} foi aprovada pela coordenação.`, grade.studentId, undefined);
                        if (grade.teacherId) {
                            await onCreateNotification('Nota Aprovada', `Sua nota de ${subjectName} para ${studentName} foi aprovada pela coordenação.`, undefined, grade.teacherId);
                        }
                    } catch (notifError) {
                        console.error('[CoordinatorDashboard] Erro ao criar notificação em lote:', notifError);
                    }
                }
            }

            // Reset selection in store (no setState — no re-render)
            store.state = { ...store.state, [studentId]: new Set<string>() };
            store.checkboxSetters.forEach((setter, key) => {
                if (key.startsWith(`${studentId}::`)) setter(false);
            });
            store.selectAllSetters.get(studentId)?.(false);
            store.footerSetters.get(studentId)?.(0);

            // Update pending grades (this WILL re-render, but it's a data change — correct)
            setPendingGradesMap(prev => {
                const studentGrades = (prev[studentId] || []).filter(g => !selected.has(g.id));
                if (studentGrades.length === 0) {
                    setPendingGradesStudents(prevS => prevS.filter(s => s.id !== studentId));
                }
                return { ...prev, [studentId]: studentGrades };
            });
            alert(`${gradesToApprove.length} disciplina(s) aprovada(s) com sucesso!`);
        } catch (error: any) {
            console.error('Erro ao aprovar em lote:', error);
            alert(`Erro ao aprovar: ${error.message || 'Erro desconhecido'}`);
        } finally {
            setLoading(false);
        }
    }, [pendingGradesMap, pendingGradesStudents, onCreateNotification, academicSubjects]);

    const handleOccurrencesFetchStudents = async () => {
        if (!occFilters.level || !occFilters.grade || !occFilters.class || !occFilters.shift) {
            alert("Por favor, selecione todos os filtros.");
            return;
        }

        setLoading(true);
        try {
            const searchYear = academicSettings?.year || new Date().getFullYear();
            const snap = await db.collection('students')
                .where('unit', '==', currentUnit)
                .where('enrolledYears', 'array-contains', String(searchYear))
                .get();

            let students = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];

            // Refinar filtros em memória (mais seguro contra divergências de string, normalização de turmas e UTF-8)
            students = students.filter((s: any) => {
                // REGRA DE STATUS: Apenas alunos CURSANDO ou ATIVO podem ter ocorrências registradas
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

                // Verificar Turno
                if (s.shift !== occFilters.shift) return false;

                // Verificar Turma (Normalized) - Resolve problema de "A" vs "01"
                if (normalizeClass(s.schoolClass) !== normalizeClass(occFilters.class)) return false;

                // Robust Grade Selection - Handles both gradeId and legacy gradeLevel strings
                const parsed = parseGradeLevel(s.gradeId || s.gradeLevel);
                const studentGradeId = parsed.grade === s.gradeLevel ? s.gradeId : resolveGradeId(s.gradeLevel) || s.gradeId;

                // If the filter is an ID, compare against resolved ID
                const currentResolvedId = resolveGradeId(s.gradeId || s.gradeLevel);
                if (currentResolvedId === occFilters.grade) return true;

                // Simple fallback for strict equality if IDs match exactly
                if (s.gradeId === occFilters.grade) return true;

                return false;
            });

            // Ordenar por ordem alfabética de nome
            students.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

            setOccStudents(students);
            if (students.length === 0) {
                alert("Nenhum aluno encontrado com esses filtros.");
            } else {
                setOccStep('select_student');
            }
        } catch (error) {
            console.error("Erro ao buscar alunos para ocorrência:", error);
            alert("Erro ao buscar alunos.");
        } finally {
            setLoading(false);
        }
    };

    const handleLicensesFetchStudents = async () => {
        if (!licenseFilters.level || !licenseFilters.grade || !licenseFilters.class || !licenseFilters.shift) {
            alert("Por favor, selecione todos os filtros.");
            return;
        }

        setLicenseLoading(true);
        try {
            const searchYear = academicSettings?.year || new Date().getFullYear();
            const snap = await db.collection('students')
                .where('unit', '==', currentUnit)
                .where('enrolledYears', 'array-contains', String(searchYear))
                .get();

            let students = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];

            // Refinar filtros em memória
            students = students.filter((s: any) => {
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;
                if (s.shift !== licenseFilters.shift) return false;
                if (normalizeClass(s.schoolClass) !== normalizeClass(licenseFilters.class)) return false;

                const parsed = parseGradeLevel(s.gradeId || s.gradeLevel);
                const studentGradeId = parsed.grade === s.gradeLevel ? s.gradeId : resolveGradeId(s.gradeLevel) || s.gradeId;

                const currentResolvedId = resolveGradeId(s.gradeId || s.gradeLevel);
                if (currentResolvedId === licenseFilters.grade) return true;
                if (s.gradeId === licenseFilters.grade) return true;

                return false;
            });

            students.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

            setLicenseStudents(students);
            if (students.length === 0) {
                alert("Nenhum aluno encontrado com esses filtros.");
            }
        } catch (error) {
            console.error("Erro ao buscar alunos para licenças:", error);
            alert("Erro ao buscar alunos.");
        } finally {
            setLicenseLoading(false);
        }
    };

    const handleSaveOccurrence = async () => {
        if (!occData.title || !occData.description || !selectedOccStudent) {
            alert("Por favor, preencha todos os campos obrigatórios.");
            return;
        }

        setIsSavingOcc(true);
        try {
            const newOcc: Omit<Occurrence, 'id'> = {
                studentId: selectedOccStudent.id,
                studentName: selectedOccStudent.name,
                gradeLevel: selectedOccStudent.gradeLevel,
                schoolClass: selectedOccStudent.schoolClass,
                shift: selectedOccStudent.shift,
                unit: selectedOccStudent.unit,
                category: occData.category as OccurrenceCategory,
                title: occData.title,
                description: occData.description,
                date: occData.date || new Date().toLocaleDateString('en-CA'),
                authorId: coordinator.id,
                authorName: coordinator.name,
                authorRole: 'Coordenação',
                isReadByStudent: false,
                timestamp: new Date().toISOString()
            };

            const docRef = await db.collection('occurrences').add(newOcc);

            // Notificação
            if (onCreateNotification) {
                await onCreateNotification(
                    'Nova Ocorrência',
                    `Você recebeu uma nova ocorrência: ${occData.title}`,
                    selectedOccStudent.id
                );
            }

            alert("Ocorrência registrada com sucesso!");
            setIsOccModalOpen(false);
            // Reset state
            setOccStep('filters');
            setSelectedOccStudent(null);
            setOccData({
                category: OccurrenceCategory.PEDAGOGICAL,
                date: new Date().toLocaleDateString('en-CA'),
                title: '',
                description: ''
            });
        } catch (error) {
            console.error("Erro ao salvar ocorrência:", error);
            alert("Erro ao salvar ocorrência.");
        } finally {
            setIsSavingOcc(false);
        }
    };

    // --- OCCURRENCE HISTORY LOGIC ---
    const handleFetchOccurrenceHistory = async () => {
        setHistoryLoading(true);
        try {
            // Fetch occurrences for this unit
            const snap = await db.collection('occurrences')
                .where('unit', '==', currentUnit)
                .orderBy('timestamp', 'desc')
                .limit(100)
                .get();

            const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as Occurrence));
            
            // Client-side filter by Shift
            const filteredData = coordinator.shift && coordinator.shift !== 'all'
                ? data.filter(occ => occ.shift === coordinator.shift)
                : data;

            setHistoryOccurrences(filteredData);
        } catch (error) {
            console.error("Erro ao buscar histórico de ocorrências:", error);
            // Fallback for missing index if orderBy timestamp fails (should be rare if index exists or simple query)
            try {
                const snap = await db.collection('occurrences')
                    .where('unit', '==', currentUnit)
                    .get();
                const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as Occurrence));
                data.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                setHistoryOccurrences(data);
            } catch (e) {
                console.error("Fallback fetch failed", e);
            }
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleDeleteOccurrence = async (id: string) => {
        if (!confirm("Tem certeza que deseja excluir esta ocorrência? Esta ação não pode ser desfeita.")) return;

        try {
            await db.collection('occurrences').doc(id).delete();
            setHistoryOccurrences(prev => prev.filter(occ => occ.id !== id));
            alert("Ocorrência excluída com sucesso.");
        } catch (error) {
            console.error("Erro ao excluir ocorrência:", error);
            alert("Erro ao excluir ocorrência.");
        }
    };

    const filteredHistory = useMemo(() => {
        let filtered = historyOccurrences;
        if (historyFilterCategory) {
            filtered = filtered.filter(occ => occ.category === historyFilterCategory);
        }
        if (historyFilterMonth) {
            filtered = filtered.filter(occ => {
                const occDate = new Date(occ.timestamp);
                return (occDate.getMonth() + 1).toString() === historyFilterMonth;
            });
        }
        if (historyFilterTerm) {
            const term = historyFilterTerm.toLowerCase();
            filtered = filtered.filter(occ =>
                occ.studentName.toLowerCase().includes(term) ||
                occ.schoolClass.toLowerCase().includes(term) ||
                occ.title.toLowerCase().includes(term) ||
                occ.gradeLevel.toLowerCase().includes(term)
            );
        }
        return filtered;
    }, [historyOccurrences, historyFilterTerm, historyFilterMonth, historyFilterCategory]);

    // --- ATTENDANCE MANAGEMENT LOGIC ---

    // 1. Helper to Filter Grades based on Segment
    const availableGradesForAttendance = useMemo(() => {
        if (!coordinator.segment || coordinator.segment === CoordinationSegment.GERAL) return academicGrades.filter(g => g.isActive);

        return academicGrades.filter(g => {
            if (!g.isActive) return false;

            if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) {
                return g.segmentId === 'seg_infantil' || g.segmentId === 'seg_fund_1';
            }
            if (coordinator.segment === CoordinationSegment.FUND2_MEDIO) {
                return g.segmentId === 'seg_fund_2' || g.segmentId === 'seg_medio';
            }
            return g.segmentId === coordinator.segment;
        });
    }, [academicGrades, coordinator.segment]);

    // 2. Helper to filter Subjects based on Grade Level
    const availableSubjectsForAttendance = useMemo(() => {
        if (!attGrade || !attShift || !attDate || !classSchedules.length) return [];

        // 1. Determine Day of Week (1-6 for Mon-Sat)
        const dateObj = safeParseDate(attDate);
        const dayOfWeek = dateObj.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat

        if (dayOfWeek === 0) return []; // No classes on Sunday

        // 2. Filter schedules strictly by IDs
        // class_schedules uses dayOfWeek: 1-6 (Segunda a Sábado) which match dateObj.getDay()
        const relevantSchedules = classSchedules.filter(sch =>
            sch.schoolId === currentUnit &&
            sch.grade === attGrade && // attGrade is ID (e.g. grade_1_ser)
            sch.class === attClass && // attClass is ID (e.g. A)
            sch.shift === attShift && // attShift is ID (e.g. shift_morning)
            sch.dayOfWeek === dayOfWeek
        );

        // 3. Extract unique Subject IDs (disc_...)
        const subjectIds = new Set<string>();
        relevantSchedules.forEach(sch => {
            sch.items.forEach(item => {
                if (item.subject) subjectIds.add(item.subject);
            });
        });

        return academicSubjects.filter(s => subjectIds.has(s.id));
    }, [academicSubjects, classSchedules, attGrade, attClass, attShift, attDate, currentUnit]);

    // 3. Reset subject when grade changes
    useEffect(() => {
        setAttSubject('');
    }, [attGrade]);

    // 4. Load Attendance Sheet
    const handleLoadCoordinatorAttendance = async () => {
        if (!attGrade || !attClass || !attSubject || !attShift) {
            alert("Preencha todos os campos obrigatórios (Série, Turno, Turma, Disciplina).");
            return;
        }

        setAttLoading(true);
        setAttStudents([]);
        setAttLoadedRecord(null);

        try {
            // A. Fetch Record for this Specific Date/Class/Subject
            // recordId pattern: YYYY-MM-DD_UNIT_GRADENAME_CLASS_SUBJECTID
            const gradeObj = academicGrades.find(g => g.id === attGrade);
            const gradeName = gradeObj?.name || '';
            const recordId = `${attDate}_${currentUnit}_${gradeName}_${attClass}_${attSubject}`;
            const recordSnap = await db.collection('attendance').doc(recordId).get();

            // A2. Fetch ALL attendance records for this class & subject & unit to calculate absences
            const allAttSnap = await db.collection('attendance')
                .where('unit', '==', currentUnit)
                .where('schoolClass', '==', attClass)
                .where('discipline', '==', attSubject)
                .get();
            const relevantRecords = allAttSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as AttendanceRecord));
            setAttendanceRecords(relevantRecords);

            // B. Fetch Students for this Class
            const studentsSnap = await db.collection('students')
                .where('unit', '==', currentUnit)
                .where('shift', '==', attShift)
                .get();

            let studentsInClass = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as Student[];

            // Refine Filtering (Normalize Class & Strict Grade ID & Enrolled in 2026)
            studentsInClass = studentsInClass.filter(s => {
                const matchesYear = s.enrolledYears?.includes('2026');
                if (!matchesYear) return false;

                const matchesGrade = s.gradeId ? s.gradeId === attGrade : parseGradeLevel(s.gradeLevel).grade === gradeName;
                return normalizeClass(s.schoolClass) === normalizeClass(attClass) &&
                    matchesGrade &&
                    s.shift === attShift;
            });

            studentsInClass.sort((a, b) => a.name.localeCompare(b.name));
            setAttStudents(studentsInClass);

            // Calculate expected lessons from schedule
            const dateObj = new Date(attDate + 'T00:00:00');
            const dayOfWeek = dateObj.getDay();
            const finalGradeId = resolveGradeId(attGrade);
            const matchingSchedule = (classSchedules || []).find((s: any) => {
                if (s.dayOfWeek !== dayOfWeek) return false;
                const sGradeId = resolveGradeId(s.grade);
                if (sGradeId !== finalGradeId) return false;
                if (attClass && normalizeClass(s.class) !== normalizeClass(attClass)) return false;
                if (attShift && normalizeShift(s.shift) !== normalizeShift(attShift)) return false;
                return true;
            });
            let scheduledLessons = 1;
            if (matchingSchedule?.items) {
                const normalizedSubj = attSubject.trim().toLowerCase();
                scheduledLessons = matchingSchedule.items.filter((item: any) =>
                    (item.subject || '').trim().toLowerCase() === normalizedSubj
                ).length || 1;
            }

            if (recordSnap.exists) {
                const record = { id: recordSnap.id, ...recordSnap.data() } as AttendanceRecord;
                setAttLoadedRecord(record);
                setAttStatuses(record.studentStatus || {});
                setAttExcusedStatuses(record.studentExcusedAbsences || {});
                setAttExcusedReasons(record.studentExcusedReasons || {});
                setAttLessonCount(record.lessonCount || scheduledLessons);
                setAttAbsenceOverrides(record.studentAbsenceCount || {});
            } else {
                // New Sheet
                const defaultStatuses: Record<string, AttendanceStatus> = {};
                studentsInClass.forEach(s => { defaultStatuses[s.id] = AttendanceStatus.PRESENT; });

                setAttLoadedRecord(null);
                setAttStatuses(defaultStatuses);
                setAttExcusedStatuses({});
                setAttExcusedReasons({});
                setAttLessonCount(scheduledLessons);
                setAttAbsenceOverrides({});
            }

        } catch (error) {
            console.error("Erro ao carregar pauta:", error);
            alert("Erro ao carregar lista de alunos.");
        } finally {
            setAttLoading(false);
        }
    };

    // 3. Save Attendance Sheet
    const handleSaveCoordinatorAttendance = async () => {
        if (attStudents.length === 0) return;
        setAttSaving(true);

        const gradeObj = academicGrades.find(g => g.id === attGrade);
        const gradeName = gradeObj?.name || '';

        const recordId = `${attDate}_${currentUnit}_${gradeName}_${attClass}_${attSubject}`;
        const record: AttendanceRecord = {
            id: recordId,
            date: attDate,
            unit: currentUnit as SchoolUnit,
            gradeLevel: gradeName,
            schoolClass: attClass,
            teacherId: coordinator.id,
            teacherName: `${coordinator.name} (Coordenação)`,
            discipline: attSubject,
            studentStatus: attStatuses,
            lessonCount: attLessonCount,
            studentAbsenceCount: attAbsenceOverrides,
            studentExcusedAbsences: attExcusedStatuses,
            studentExcusedReasons: attExcusedReasons
        };

        try {
            await db.collection('attendance').doc(recordId).set(record);
            alert("Frequência salva com sucesso!");
            setAttLoadedRecord(record);
            setAttendanceRecords(prev => {
                const idx = prev.findIndex(r => r.id === recordId);
                if (idx > -1) {
                    const next = [...prev];
                    next[idx] = record;
                    return next;
                }
                return [...prev, record];
            });
        } catch (error) {
            console.error("Erro ao salvar frequência:", error);
            alert("Erro ao salvar.");
        } finally {
            setAttSaving(false);
        }
    };


    const handleMarkAsRead = async (messageId: string) => {
        try {
            await db.collection('schoolMessages').doc(messageId).update({
                status: 'read'
            });
        } catch (error) {
            console.error("Error marking as read:", error);
            alert("Erro ao marcar como lida.");
        }
    };

    const handleSendReply = async (message: SchoolMessage) => {
        const responseToSave = String(replyText).trim();
        if (!responseToSave) {
            alert("Por favor, escreva uma mensagem antes de enviar.");
            return;
        }

        setIsSendingReply(true);
        console.log("Enviando resposta:", { msgId: message.id, response: responseToSave });

        try {
            await db.collection('schoolMessages').doc(message.id).update({
                status: 'read',
                response: responseToSave,
                responseTimestamp: new Date().toISOString(),
                responseAuthor: coordinator.name,
                responseAuthorId: coordinator.id
            });

            if (onCreateNotification) {
                console.log("Calling onCreateNotification for studentId:", message.studentId);
                await onCreateNotification(
                    "Nova Resposta da Coordenação",
                    `Sua mensagem sobre "${message.messageType}" foi respondida.`,
                    message.studentId
                );
            } else {
                console.error("onCreateNotification prop is MISSING in CoordinatorDashboard!");
                alert("DEBUG: onCreateNotification is missing! Notification won't be sent.");
            }

            setReplyingTo(null);
            setReplyText('');
            // REPLACE ALERT WITH DIALOG
            showDialog({
                type: 'alert',
                title: 'Sucesso',
                message: 'Sua resposta foi enviada com sucesso ao aluno.',
                variant: 'success'
            });
        } catch (error) {
            console.error("Erro ao enviar resposta:", error);
            showDialog({
                type: 'alert',
                title: 'Erro',
                message: 'Erro ao enviar resposta. Verifique sua conexão.',
                variant: 'danger'
            });
        } finally {
            setIsSendingReply(false);
        }
    };

    const handleCalculateAttendanceReport = async () => {
        setLoadingReport(true);
        try {
            // 1. Fetch all teachers for currentUnit
            const teachersSnap = await db.collection('teachers').get();
            const fetchedTeachers = teachersSnap.docs
                .map(doc => ({ id: doc.id, ...doc.data() } as Teacher))
                .filter(t => t.unit === currentUnit);

            // 2. Set up dates
            let startDateStr = '';
            let endDateStr = '';
            const today = new Date();
            const todayStr = today.toLocaleDateString('en-CA');

            if (reportType === 'monthly') {
                startDateStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-01`;
                const endOfMonthDate = new Date(reportYear, reportMonth, 0);
                const lastDayOfMonthStr = `${reportYear}-${String(reportMonth).padStart(2, '0')}-${String(endOfMonthDate.getDate()).padStart(2, '0')}`;
                
                const isCurrentMonth = today.getFullYear() === reportYear && (today.getMonth() + 1) === reportMonth;
                endDateStr = isCurrentMonth
                    ? `${reportYear}-${String(reportMonth).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
                    : lastDayOfMonthStr;
            } else if (reportType === 'bimester') {
                // Try to load official bimester settings from the 'academic_settings' collection
                let targetBimesters = academicSettings?.bimesters;
                try {
                    const settingsSnap = await db.collection('academic_settings')
                        .where('year', '==', reportYear)
                        .where('unit', '==', currentUnit)
                        .limit(1)
                        .get();
                    if (!settingsSnap.empty) {
                        const settingsData = settingsSnap.docs[0].data();
                        if (settingsData && settingsData.bimesters) {
                            targetBimesters = settingsData.bimesters;
                        }
                    }
                } catch (err) {
                    console.error("Error fetching official academic_settings from Firestore:", err);
                }

                // If not found in database, clone from global 'all' or fallback to DEFAULT_BIMESTERS constants
                if (!targetBimesters) {
                    try {
                        const allSettingsSnap = await db.collection('academic_settings')
                            .where('year', '==', reportYear)
                            .where('unit', '==', 'all')
                            .limit(1)
                            .get();
                        if (!allSettingsSnap.empty) {
                            const allSettingsData = allSettingsSnap.docs[0].data();
                            targetBimesters = allSettingsData.bimesters;
                        }
                    } catch (err) {
                        console.error("Error fetching base academic_settings:", err);
                    }
                }

                const finalBimesters = targetBimesters || [
                    { number: 1, label: '1º Bimestre', startDate: `${reportYear}-01-19`, endDate: `${reportYear}-04-17` },
                    { number: 2, label: '2º Bimestre', startDate: `${reportYear}-04-20`, endDate: `${reportYear}-06-25` },
                    { number: 3, label: '3º Bimestre', startDate: `${reportYear}-07-06`, endDate: `${reportYear}-09-18` },
                    { number: 4, label: '4º Bimestre', startDate: `${reportYear}-09-21`, endDate: `${reportYear}-12-18` }
                ];

                const bimesterConfig = finalBimesters.find((b: any) => b.number === reportBimester);
                if (bimesterConfig) {
                    startDateStr = bimesterConfig.startDate;
                    endDateStr = bimesterConfig.endDate;
                } else {
                    // Safety absolute fallback
                    const estMap: Record<number, { s: string, e: string }> = {
                        1: { s: `${reportYear}-02-01`, e: `${reportYear}-04-30` },
                        2: { s: `${reportYear}-05-01`, e: `${reportYear}-07-31` },
                        3: { s: `${reportYear}-08-01`, e: `${reportYear}-09-30` },
                        4: { s: `${reportYear}-10-01`, e: `${reportYear}-12-20` },
                    };
                    const est = estMap[reportBimester];
                    startDateStr = est.s;
                    endDateStr = est.e;
                }
            } else { // daily
                startDateStr = reportDailyDate;
                endDateStr = reportDailyDate;
            }

            // 3. Fetch all attendance records for unit/period
            const attendanceSnap = await db.collection('attendance')
                .where('unit', '==', currentUnit)
                .where('date', '>=', startDateStr)
                .where('date', '<=', endDateStr)
                .get();
            const attendanceRecords = attendanceSnap.docs.map(doc => doc.data() as AttendanceRecord);

            // 3b. Fetch class schedules directly from Firestore for this unit (avoids stale state)
            const schedulesSnap = await db.collection('class_schedules')
                .where('schoolId', '==', currentUnit)
                .get();
            const fetchedSchedules: ClassSchedule[] = schedulesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClassSchedule));

            // 4. Filter out Educação Infantil teachers (this segment has no daily roll call)
            const INFANTIL_GRADE_IDS = new Set([
                'grade_bercario', 'grade_nivel_1', 'grade_nivel_2',
                'grade_nivel_3', 'grade_nivel_4', 'grade_nivel_5'
            ]);
            const isInfantilOnly = (teacher: Teacher): boolean => {
                const assignments = teacher.assignments || [];
                if (assignments.length === 0) return false;
                return assignments.every(a => {
                    const gradeId = a.gradeId || resolveGradeId(a.gradeLevel) || a.gradeLevel;
                    return INFANTIL_GRADE_IDS.has(gradeId);
                });
            };

            const isMusicSubject = (s: string): boolean => {
                if (!s) return false;
                const lower = s.toLowerCase().trim();
                if (
                    lower === 'música' || 
                    lower === 'musica' || 
                    lower === 'disc_musica' || 
                    lower === 'v1sokhir7mjcbss8ykzk'
                ) return true;
                const dbSubj = academicSubjects?.find(subj => subj.id === s || subj.id.toLowerCase() === lower);
                if (dbSubj) {
                    const dbName = (dbSubj.name || dbSubj.label || '').trim().toLowerCase();
                    if (dbName === 'música' || dbName === 'musica') return true;
                }
                return false;
            };

            const isMusicOnly = (teacher: Teacher): boolean => {
                const assignments = teacher.assignments || [];
                if (assignments.length > 0) {
                    const hasAnySubject = assignments.some(a => a.subjects && a.subjects.length > 0);
                    if (hasAnySubject) {
                        return assignments.every(a => 
                            !a.subjects || a.subjects.length === 0 || a.subjects.every(s => isMusicSubject(s))
                        );
                    }
                }
                
                // Fallback para teacher.subjects
                const subjects = teacher.subjects || [];
                if (subjects.length > 0) {
                    return subjects.every(s => isMusicSubject(s as string));
                }
                
                return false;
            };

            const getSubjectShortLabel = (subjectId: string) => {
                const lowerId = subjectId.toLowerCase();
                if (
                    lowerId.includes('producao_texto') || 
                    lowerId.includes('produção_de_texto') || 
                    lowerId.includes('producaodetexto') ||
                    lowerId === 'kzkirs0fvjy8r0rsrkkm'
                ) {
                    return 'P. Texto';
                }

                const dbSubj = academicSubjects?.find(s => s.id === subjectId);
                if (dbSubj) {
                    const dbName = (dbSubj.name || dbSubj.label || '').trim().toLowerCase();
                    if (dbName === 'produção de texto' || dbName === 'producao de texto') {
                        return 'P. Texto';
                    }
                    const short = dbSubj.shortLabel || dbSubj.shortName || dbSubj.label || dbSubj.name;
                    if (short) {
                        if (short.length <= 6 && short.includes('/')) {
                            return short;
                        }
                        if (short.includes('/')) {
                            const parts = short.split('/');
                            const prefix = parts[0].trim().slice(0, 3);
                            const suffix = parts[1].trim();
                            return `${prefix}/${suffix}`;
                        }
                        if (short.length <= 4) return short;
                        return short.slice(0, 3);
                    }
                }
                const staticShort = SUBJECT_SHORT_LABELS[subjectId] || SUBJECT_SHORT_LABELS[subjectId.toLowerCase()];
                if (staticShort) return staticShort;
                const clean = subjectId.replace('disc_', '');
                return clean.charAt(0).toUpperCase() + clean.slice(1, 3);
            };

            const eligibleTeachers = fetchedTeachers.filter(t => !isInfantilOnly(t) && !isMusicOnly(t));

            // 5. Process each eligible teacher
            const processedData = eligibleTeachers.map(teacher => {
                // Count performed: any attendance record where teacherId matches this teacher
                // Count performed: only count attendance records that match the teacher's assignments by technical IDs
                const teacherRecords = attendanceRecords.filter(rec => {
                    const isDirectMatch = rec.teacherId === teacher.id;
                    const isSavedByCoordinator = !fetchedTeachers.some(t => t.id === rec.teacherId);

                    if (isDirectMatch || isSavedByCoordinator) {
                        return teacher.assignments?.some(a => {
                            const aGradeId = resolveGradeId(a.gradeId || a.gradeLevel);
                            const recGradeId = resolveGradeId(rec.gradeLevel);
                            if (!aGradeId || !recGradeId || aGradeId !== recGradeId) return false;
                            
                            // If the teacher assignment specifies a class, it must match. Otherwise, it matches any class.
                            if (a.class && normalizeClass(a.class) !== normalizeClass(rec.schoolClass)) return false;
                            
                            return a.subjects?.some(s => s.toLowerCase() === rec.discipline?.toLowerCase());
                        });
                    }
                    return false;
                });

                // Count expected and dynamic counts
                let expectedCount = 0;
                let performedCount = 0;
                const matchedRecordIds = new Set<string>();
                const activeClasses = new Set<string>();
                const activeSubjects = new Set<string>();

                if (reportType === 'daily') {
                    // Daily calculation: expected count is 1 for each scheduled subject on this date
                    teacher.assignments?.forEach(a => {
                        const gradeId = a.gradeId || a.gradeLevel;
                        const resolvedGradeId = resolveGradeId(gradeId);

                        // Resolve full grade name for filter/calendar matching
                        const gradeObj = academicGrades.find(g =>
                            (resolvedGradeId && g.id === resolvedGradeId) ||
                            g.id === gradeId ||
                            g.name === gradeId ||
                            g.name?.startsWith(gradeId + ' ') ||
                            (gradeId && g.name?.split(' - ')[0] === gradeId)
                        );
                        const gradeName = gradeObj?.name || gradeId || '';
                        const finalGradeId = resolvedGradeId || gradeId;

                        a.subjects?.filter(subj => !isMusicSubject(subj)).forEach(subj => {
                            // Check if this subject is scheduled for this date
                            let subjExpectedCount = 0;
                            const hasAnySchedulesForClass = fetchedSchedules?.some(s => 
                                resolveGradeId(s.grade) === finalGradeId && 
                                (!a.class || normalizeClass(s.class) === normalizeClass(a.class)) && 
                                normalizeShift(s.shift) === normalizeShift(a.shift)
                            );

                            if (hasAnySchedulesForClass && fetchedSchedules && fetchedSchedules.length > 0) {
                                const curDate = new Date(reportDailyDate + 'T00:00:00');
                                const dayOfWeek = curDate.getDay();
                                
                                // Check calendar events for this day
                                let isHoliday = false;
                                let isExtraSchoolDay = false;
                                (calendarEvents || []).forEach((e: any) => {
                                    const s = new Date(e.startDate + 'T00:00:00');
                                    const f = e.endDate ? new Date(e.endDate + 'T00:00:00') : new Date(e.startDate + 'T00:00:00');
                                    if (curDate >= s && curDate <= f) {
                                        if (e.type === 'holiday_national' || e.type === 'holiday_state' || e.type === 'holiday_municipal' || e.type === 'holiday_school' || e.type === 'vacation' || e.type === 'recess') {
                                            isHoliday = true;
                                        } else if ((e.type === 'school_day' || e.type === 'substitution') && e.substituteDayOfWeek !== undefined) {
                                            isExtraSchoolDay = true;
                                        }
                                    }
                                });
                                
                                const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                                if (!isHoliday && (!isWeekend || isExtraSchoolDay)) {
                                    const matchingSchedule = (fetchedSchedules || []).find((s: any) => {
                                        if (s.dayOfWeek !== dayOfWeek) return false;
                                        const sGradeId = resolveGradeId(s.grade);
                                        if (sGradeId !== finalGradeId) return false;
                                        if (a.class && normalizeClass(s.class) !== normalizeClass(a.class)) return false;
                                        if (a.shift && normalizeShift(s.shift) !== normalizeShift(a.shift)) return false;
                                        return true;
                                    });
                                    
                                    if (matchingSchedule?.items) {
                                        const normalizedSubj = subj.trim().toLowerCase();
                                        const count = matchingSchedule.items.filter((item: any) =>
                                            (item.subject || '').trim().toLowerCase() === normalizedSubj
                                        ).length;
                                        subjExpectedCount = count;
                                    }
                                }
                            } else {
                                // Fallback: check if date is a school day, default count is 1
                                const schoolDays = calculateSchoolDays(
                                    reportDailyDate,
                                    reportDailyDate,
                                    calendarEvents || [],
                                    currentUnit,
                                    gradeName,
                                    a.class || 'Única',
                                    a.shift
                                );
                                if (schoolDays > 0) {
                                    subjExpectedCount = 1;
                                }
                            }

                            if (subjExpectedCount > 0) {
                                expectedCount += subjExpectedCount;
                                
                                // Check if teacher performed this call on this date
                                const matchingRec = teacherRecords.find(rec => {
                                    if (rec.date !== reportDailyDate) return false;
                                    const recGradeId = resolveGradeId(rec.gradeLevel);
                                    if (recGradeId !== finalGradeId) return false;
                                    if (a.class && normalizeClass(a.class) !== normalizeClass(rec.schoolClass)) return false;
                                    return rec.discipline?.toLowerCase() === subj.toLowerCase();
                                });
                                
                                // Guard: only count a record once across all assignment iterations.
                                if (matchingRec && !matchedRecordIds.has(matchingRec.id)) {
                                    performedCount += subjExpectedCount; // Equals expected count on this day
                                    matchedRecordIds.add(matchingRec.id);
                                }

                                const technicalGradeId = resolvedGradeId || gradeId;
                                const assignmentKey = `${technicalGradeId}_${normalizeClass(a.class || 'Única')}_${normalizeShift(a.shift)}`;
                                activeClasses.add(assignmentKey);
                                activeSubjects.add(subj);
                            }
                        });
                    });
                } else {
                    // Monthly / Bimonthly calculations: iterate day-by-day using the real schedule
                    teacher.assignments?.forEach(a => {
                        const gradeId = a.gradeId || a.gradeLevel;
                        const resolvedGradeId = resolveGradeId(gradeId);

                        // Resolve full grade name for schedule matching
                        const gradeObj = academicGrades.find(g =>
                            (resolvedGradeId && g.id === resolvedGradeId) ||
                            g.id === gradeId ||
                            g.name === gradeId ||
                            g.name?.startsWith(gradeId + ' ') ||
                            (gradeId && g.name?.split(' - ')[0] === gradeId)
                        );
                        const gradeName = gradeObj?.name || gradeId || '';
                        const finalGradeId = resolvedGradeId || gradeId;

                        // Check if there is any schedule entry for this assignment
                        // If assignment has no class specified, match any class in schedule
                        const hasAnySchedulesForClass = fetchedSchedules?.some(s =>
                            resolveGradeId(s.grade) === finalGradeId &&
                            (!a.class || normalizeClass(s.class) === normalizeClass(a.class)) &&
                            normalizeShift(s.shift) === normalizeShift(a.shift)
                        );

                        a.subjects?.filter(subj => !isMusicSubject(subj)).forEach(subj => {
                            let subjExpectedCount = 0;

                            if (hasAnySchedulesForClass && fetchedSchedules && fetchedSchedules.length > 0) {
                                // PRIMARY: Iterate day-by-day using the real schedule (same logic as daily mode)
                                const cur = new Date(startDateStr + 'T00:00:00');
                                const end = new Date(endDateStr + 'T00:00:00');
                                while (cur <= end) {
                                    const dateStr = cur.toISOString().split('T')[0];
                                    const dayOfWeek = cur.getDay();
                                    
                                    // Skip weekends unless it's an extra school day
                                    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                                    
                                    // Check calendar events for this day
                                    let isHoliday = false;
                                    let isExtraSchoolDay = false;
                                    (calendarEvents || []).forEach((e: any) => {
                                        const s = new Date(e.startDate + 'T00:00:00');
                                        const f = e.endDate ? new Date(e.endDate + 'T00:00:00') : new Date(e.startDate + 'T00:00:00');
                                        if (cur >= s && cur <= f) {
                                            if (e.type === 'holiday_national' || e.type === 'holiday_state' || e.type === 'holiday_municipal' || e.type === 'holiday_school' || e.type === 'vacation' || e.type === 'recess') {
                                                isHoliday = true;
                                            } else if ((e.type === 'school_day' || e.type === 'substitution') && e.substituteDayOfWeek !== undefined) {
                                                // Only counts as extra school day if it specifies a substitute day (real Saturday replacement)
                                                isExtraSchoolDay = true;
                                            }
                                        }
                                    });
                                    
                                    if (!isHoliday && (!isWeekend || isExtraSchoolDay)) {
                                        // Count how many times this subject appears in the schedule for this day
                                        const matchingSchedule = (fetchedSchedules || []).find((s: any) => {
                                            if (s.dayOfWeek !== dayOfWeek) return false;
                                            const sGradeId = resolveGradeId(s.grade);
                                            if (sGradeId !== finalGradeId) return false;
                                            if (a.class && normalizeClass(s.class) !== normalizeClass(a.class)) return false;
                                            if (a.shift && normalizeShift(s.shift) !== normalizeShift(a.shift)) return false;
                                            return true;
                                        });
                                        
                                        if (matchingSchedule?.items) {
                                            const normalizedSubj = subj.trim().toLowerCase();
                                            const count = matchingSchedule.items.filter((item: any) =>
                                                (item.subject || '').trim().toLowerCase() === normalizedSubj
                                            ).length;
                                            
                                            if (count > 0) {
                                                subjExpectedCount += count;
                                                
                                                // Check if teacher performed this call on this date
                                                const matchingRec = teacherRecords.find(rec => {
                                                    if (rec.date !== dateStr) return false;
                                                    const recGradeId = resolveGradeId(rec.gradeLevel);
                                                    if (recGradeId !== finalGradeId) return false;
                                                    if (a.class && normalizeClass(a.class) !== normalizeClass(rec.schoolClass)) return false;
                                                    return rec.discipline?.toLowerCase() === subj.toLowerCase();
                                                });
                                                
                                                // Guard: only count a record once, even if multiple assignment
                                                // iterations match the same attendance record (e.g. when a.class
                                                // is empty and the same record is found for multiple turmas).
                                                if (matchingRec && !matchedRecordIds.has(matchingRec.id)) {
                                                    performedCount += count; // Equals expected count on this day
                                                    matchedRecordIds.add(matchingRec.id);
                                                }
                                            }
                                        }
                                    }
                                    cur.setDate(cur.getDate() + 1);
                                }
                            } else {
                                // FALLBACK: No schedule found — use school days × weekly matrix frequency / 5
                                const schoolDays = calculateSchoolDays(
                                    startDateStr,
                                    endDateStr,
                                    calendarEvents || [],
                                    currentUnit,
                                    gradeName,
                                    a.class || 'Única',
                                    a.shift
                                );

                                let weeklyHours = 0;

                                // 1. Dynamic matrix
                                if (matrices && matrices.length > 0) {
                                    const matchingMatrix = matrices.find(m =>
                                        (m.unit === currentUnit || !m.unit) &&
                                        (m.shift === a.shift || !m.shift) &&
                                        (m.gradeId === finalGradeId || m.gradeId === gradeId ||
                                            (m.gradeId && finalGradeId && (m.gradeId.includes(finalGradeId) || finalGradeId.includes(m.gradeId))))
                                    );
                                    if (matchingMatrix) {
                                        const matrixSubj = matchingMatrix.subjects.find(s =>
                                            s.id === subj || s.id?.toLowerCase() === subj?.toLowerCase()
                                        );
                                        if (matrixSubj) weeklyHours = matrixSubj.weeklyHours;
                                    }
                                }

                                // 2. Academic subjects collection
                                if (weeklyHours === 0 && academicSubjects && academicSubjects.length > 0) {
                                    const acadSubj = academicSubjects.find(s => s.id === subj || s.name === subj);
                                    if (acadSubj?.weeklyHours) {
                                        const k = Object.keys(acadSubj.weeklyHours).find(key =>
                                            gradeName.includes(key) || key.includes(gradeName.split(' - ')[0])
                                        );
                                        if (k) weeklyHours = acadSubj.weeklyHours[k];
                                    }
                                }

                                // 3. Static fallback
                                if (weeklyHours === 0) {
                                    let levelKey = '';
                                    if (gradeName.includes('Fundamental I')) levelKey = 'Fundamental I';
                                    else if (gradeName.includes('Fundamental II')) levelKey = 'Fundamental II';
                                    else if (gradeName.includes('Ensino Médio') || gradeName.includes('Série')) levelKey = 'Ensino Médio';
                                    if (levelKey && CURRICULUM_MATRIX[levelKey]) {
                                        weeklyHours = CURRICULUM_MATRIX[levelKey][subj] || 0;
                                    }
                                }

                                if (weeklyHours > 0 && schoolDays > 0) {
                                    subjExpectedCount = Math.round((weeklyHours / 5) * schoolDays);
                                    
                                    // Fallback: sum up matching records' lessonCount
                                    const matchingRecs = teacherRecords.filter(rec => {
                                        const recGradeId = resolveGradeId(rec.gradeLevel);
                                        if (recGradeId !== finalGradeId) return false;
                                        if (a.class && normalizeClass(a.class) !== normalizeClass(rec.schoolClass)) return false;
                                        return rec.discipline?.toLowerCase() === subj.toLowerCase();
                                    });
                                    const sumPerformed = matchingRecs.reduce((sum, rec) => {
                                        matchedRecordIds.add(rec.id);
                                        return sum + (Number(rec.lessonCount) || 1);
                                    }, 0);
                                    performedCount += Math.min(subjExpectedCount, sumPerformed);
                                }
                            }

                            if (subjExpectedCount > 0) {
                                expectedCount += subjExpectedCount;
                                const technicalGradeId = resolvedGradeId || gradeId;
                                const assignmentKey = `${technicalGradeId}_${normalizeClass(a.class || 'Única')}_${normalizeShift(a.shift)}`;
                                activeClasses.add(assignmentKey);
                                activeSubjects.add(subj);
                            }
                        });
                    });
                }

                // Add classes/subjects from actual performed attendance records in the period to cover unscheduled/extra classes
                teacherRecords.filter(rec => !isMusicSubject(rec.discipline || '')).forEach(rec => {
                    // Try to map back to the teacher's original assignment key to prevent duplicates
                    const matchingAssignment = teacher.assignments?.find(a => {
                        const aGradeId = resolveGradeId(a.gradeId || a.gradeLevel);
                        const recGradeId = resolveGradeId(rec.gradeLevel);
                        if (!aGradeId || !recGradeId || aGradeId !== recGradeId) return false;
                        if (a.class && normalizeClass(a.class) !== normalizeClass(rec.schoolClass)) return false;
                        return a.subjects?.some(s => s.toLowerCase() === rec.discipline?.toLowerCase());
                    });

                    if (matchingAssignment) {
                        const aGradeId = resolveGradeId(matchingAssignment.gradeId || matchingAssignment.gradeLevel) || matchingAssignment.gradeLevel;
                        const assignmentKey = `${aGradeId}_${normalizeClass(matchingAssignment.class || 'Única')}_${normalizeShift(matchingAssignment.shift)}`;
                        activeClasses.add(assignmentKey);
                    } else if (rec.gradeLevel) {
                        // Fallback for extra/unmapped classes that don't match any assignment
                        const technicalGradeId = resolveGradeId(rec.gradeLevel) || rec.gradeLevel;
                        activeClasses.add(`${technicalGradeId}_${normalizeClass(rec.schoolClass || 'Única')}_unmapped`);
                    }

                    if (rec.discipline) {
                        activeSubjects.add(rec.discipline);
                    }
                });

                // Add performed count for any unmapped records that were not matched during schedule loops
                teacherRecords.filter(rec => !isMusicSubject(rec.discipline || '')).forEach(rec => {
                    if (!matchedRecordIds.has(rec.id)) {
                        performedCount += Number(rec.lessonCount) || 1;
                    }
                });

                let statusColor: 'green' | 'yellow' | 'red' = 'green';
                if (expectedCount > 0) {
                    if (performedCount === 0) {
                        statusColor = 'red';
                    } else if (performedCount < expectedCount) {
                        statusColor = 'yellow';
                    } else {
                        statusColor = 'green';
                    }
                }
                if (expectedCount === 0 && performedCount > 0) {
                    statusColor = 'green';
                }

                return {
                    teacherId: teacher.id,
                    teacherName: teacher.name || 'Professor sem nome',
                    assignments: teacher.assignments || [],
                    performedCount,
                    expectedCount,
                    statusColor,
                    activeClassesCount: activeClasses.size,
                    activeSubjectsCount: activeSubjects.size,
                    activeSubjectsList: Array.from(activeSubjects)
                        .map(sub => getSubjectShortLabel(sub))
                        .filter((val, i, arr) => arr.indexOf(val) === i)
                };
            });

            // Sort: highest engagement rate first
            processedData.sort((a, b) => {
                const rateA = a.expectedCount > 0 ? (a.performedCount / a.expectedCount) : (a.performedCount > 0 ? 1 : 0);
                const rateB = b.expectedCount > 0 ? (b.performedCount / b.expectedCount) : (b.performedCount > 0 ? 1 : 0);
                if (rateB !== rateA) return rateB - rateA;
                return a.teacherName.localeCompare(b.teacherName);
            });

            // Filter: if daily, only show teachers who have scheduled or performed calls on this day
            const filteredReportData = reportType === 'daily'
                ? processedData.filter(item => item.expectedCount > 0 || item.performedCount > 0)
                : processedData;

            setAttendanceReportData(filteredReportData);
        } catch (error) {
            console.error("Error calculating attendance report:", error);
            alert("Erro ao gerar relatório de chamadas.");
        } finally {
            setLoadingReport(false);
        }
    };

    useEffect(() => {
        if (attendanceSubTab === 'report' && currentUnit) {
            handleCalculateAttendanceReport();
        }
    }, [attendanceSubTab, currentUnit, reportMonth, reportYear, reportType, reportBimester, reportDailyDate]);

    // --- CRM LOGIC ---
    useEffect(() => {
        if (activeTab === 'crm') {
            loadCrmAttendances();
        }
    }, [activeTab, currentUnit]);

    const loadCrmAttendances = async () => {
        setCrmLoading(true);
        try {
            const snap = await db.collection('pedagogical_attendances')
                .where('unit', '==', currentUnit)
                .orderBy('timestamp', 'desc')
                .get();

            const docs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as PedagogicalAttendance));
            setCrmAttendances(docs);
        } catch (error: any) {
            console.error("Error loading CRM attendances:", error);
            alert("Erro ao carregar atendimentos: " + error.message);
        } finally {
            setCrmLoading(false);
        }
    };

    const handleSearchStudentsForCrm = async (searchTerm: string) => {
        setCrmStudentSearch(searchTerm);
        if (searchTerm.length < 3) {
            setCrmMatchingStudents([]);
            return;
        }

        try {
            const snap = await db.collection('students')
                .where('unit', '==', currentUnit)
                .get();

            const allStudents = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));

            // Filter by search term AND coordinator's segment
            const allowedGradeIds = new Set(availableGradesForAttendance.map(g => g.id));
            const allowedGradeNames = new Set(availableGradesForAttendance.map(g => g.name));

            const filtered = allStudents.filter(s => {
                const matchesSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.code.includes(searchTerm);
                if (!matchesSearch) return false;

                // REGRA DE STATUS: Apenas alunos CURSANDO ou ATIVO aparecem na busca CRM
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

                // Segment Restriction
                if (!coordinator.segment || coordinator.segment === CoordinationSegment.GERAL) return true;

                if (s.gradeId) return allowedGradeIds.has(s.gradeId);

                // Fallback to gradeLevel name if gradeId is missing
                const { grade: sGradeName } = parseGradeLevel(s.gradeLevel);
                return allowedGradeNames.has(sGradeName) || allowedGradeNames.has(s.gradeLevel);
            });

            setCrmMatchingStudents(filtered.slice(0, 5));
        } catch (error) {
            console.error("Error searching students:", error);
        }
    };

    const handleSaveCrmAttendance = async () => {
        if (!crmSelectedStudent || !crmForm.topic || !crmForm.date) {
            alert("Por favor, selecione um aluno, informe a data e a pauta do atendimento.");
            return;
        }

        setCrmLoading(true);
        try {
            const now = new Date().toISOString();
            const recordData = {
                ...crmForm,
                studentId: crmSelectedStudent.id,
                studentName: crmSelectedStudent.name,
                gradeLevel: crmSelectedStudent.gradeLevel,
                schoolClass: crmSelectedStudent.schoolClass,
                shift: crmSelectedStudent.shift,
                unit: currentUnit,
                authorId: coordinator.id,
                authorName: coordinator.name,
                timestamp: now
            };

            if (crmForm.id) {
                await db.collection('pedagogical_attendances').doc(crmForm.id).update(recordData);
            } else {
                await db.collection('pedagogical_attendances').add(recordData);
            }

            setIsCrmModalOpen(false);
            resetCrmForm();
            loadCrmAttendances();
        } catch (error) {
            console.error("Error saving CRM attendance:", error);
            alert("Erro ao salvar atendimento.");
        } finally {
            setCrmLoading(false);
        }
    };

    // --- ACCESS CONTROL LOGIC ---
    useEffect(() => {
        if (activeTab === 'access_control' && currentUnit) {
            loadAccessRecords();
        }
    }, [activeTab, currentUnit]);
    // REAL-TIME LISTENER FOR ACCESS RECORDS
    useEffect(() => {
        if (!currentUnit || activeTab !== 'access_control') return;

        setAccessLoading(true);
        const unsubscribe = db.collection('accessRecords')
            .where('unit', '==', currentUnit)
            .orderBy('timestamp', 'desc')
            .limit(50)
            .onSnapshot(snapshot => {
                const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
                setAccessRecords(data);
                setAccessLoading(false);
            }, error => {
                console.error("Error loading access records:", error);
                setAccessLoading(false);
            });

        return () => unsubscribe();
    }, [currentUnit, activeTab]);

    // Removed manual loadAccessRecords as we now listen to changes
    const loadAccessRecords = () => { }; // No-op to keep TS happy if used elsewhere, or remove calls.

    const handleSearchStudentsForAccess = async (searchTerm: string) => {
        setAccessStudentSearch(searchTerm);
        if (searchTerm.length < 3) {
            setAccessFilteredStudents([]);
            return;
        }

        try {
            const snap = await db.collection('students')
                .where('unit', '==', currentUnit)
                .get();

            const allStudents = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
            const allowedGradeIds = new Set(availableGradesForAttendance.map(g => g.id));
            const allowedGradeNames = new Set(availableGradesForAttendance.map(g => g.name));

            const filtered = allStudents.filter(s => {
                const matchesSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.code.includes(searchTerm);
                if (!matchesSearch) return false;

                // REGRA DE STATUS: Apenas alunos CURSANDO ou ATIVO aparecem na busca de acessos
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

                // REGRA DO ANO LETIVO: Apenas alunos matriculados no ano letivo atual
                const currentYear = String(academicSettings?.year || new Date().getFullYear());
                if (!s.enrolledYears?.includes(currentYear)) {
                    return false;
                }

                if (!coordinator.segment || coordinator.segment === CoordinationSegment.GERAL) return true;
                if (s.gradeId) return allowedGradeIds.has(s.gradeId);
                const { grade: sGradeName } = parseGradeLevel(s.gradeLevel);
                return allowedGradeNames.has(sGradeName) || allowedGradeNames.has(s.gradeLevel);
            });

            setAccessFilteredStudents(filtered.slice(0, 5));
        } catch (error) {
            console.error("Error searching students for access:", error);
        }
    };

    const handleSaveAccessRecord = async () => {
        if (!accessSelectedStudent || !accessForm.reason || !accessForm.authorizer) {
            alert("Por favor, preencha todos os campos e selecione um aluno.");
            return;
        }

        setAccessLoading(true);
        try {
            const record = {
                ...accessForm,
                studentId: accessSelectedStudent.id,
                studentCode: accessSelectedStudent.code, // Save the correct access code
                studentName: accessSelectedStudent.name,
                studentGrade: accessSelectedStudent.gradeLevel,
                studentClass: accessSelectedStudent.schoolClass,
                studentShift: accessSelectedStudent.shift,
                unit: currentUnit,
                coordinatorId: coordinator.id,
                coordinatorName: coordinator.name,
                timestamp: new Date().toISOString()
            };

            const docRef = await db.collection('accessRecords').add(record);

            // AUTO-AUTHORIZE WITH GATEKEEPER IF 'Saída Antecipada'
            if (accessForm.type === 'Saída Antecipada') {
                const releaseRecord = {
                    studentId: accessSelectedStudent.id,
                    studentName: accessSelectedStudent.name,
                    studentCode: accessSelectedStudent.code,
                    gradeLevel: accessSelectedStudent.gradeLevel,
                    schoolClass: accessSelectedStudent.schoolClass,
                    unit: currentUnit,
                    timestamp: new Date().toISOString(),
                    coordinatorId: coordinator.id,
                    coordinatorName: coordinator.name,
                    status: 'pending',
                    linkedAccessRecordId: docRef.id,
                    reason: accessForm.reason,
                    studentPhoto: accessSelectedStudent.photoUrl || null,
                    shift: accessSelectedStudent.shift || null
                };

                await db.collection('authorized_releases').add(releaseRecord);
            }

            // Notify Student/Parents
            if (onCreateNotification) {
                const title = accessForm.type === 'Saída Antecipada' ? 'Saída Antecipada Registrada' : 'Entrada Tardia Registrada';
                const message = `O aluno(a) ${accessSelectedStudent.name} teve uma ${accessForm.type.toLowerCase()} registrada.\nMotivo: ${accessForm.reason}\nAutorizado por: ${accessForm.authorizer} (${accessForm.authorizerRelation})`;

                await onCreateNotification(title, message, accessSelectedStudent.id, undefined);
            }

            setIsAccessModalOpen(false);
            setAccessSelectedStudent(null);
            setAccessStudentSearch('');
            setAccessForm({
                type: 'Saída Antecipada',
                reason: '',
                authorizer: '',
                authorizerRelation: 'Pai',
                hasProof: false
            });
            loadAccessRecords();
        } catch (error) {
            console.error("Error saving access record:", error);
            alert("Erro ao salvar registro.");
        } finally {
            setAccessLoading(false);
        }
    };

    const handleDeleteAccessRecord = async (id: string) => {
        if (!window.confirm("Deseja excluir este registro?")) return;
        try {
            await db.collection('accessRecords').doc(id).delete();
            loadAccessRecords();
        } catch (error) {
            console.error("Error deleting record:", error);
        }
    };

    const handleAuthorizeDeparture = async (student: Student) => {
        if (!window.confirm(`Autorizar a saída de ${student.name} agora?`)) return;

        try {
            // RELEASE-LOGGING FIX: unexpected behavior found where "Quick Authorize"
            // was not creating a permanent Access Record, only a temporary Release ticket.
            // We must create the Access Record first to track history and Exit Time.

            const accessRecord = {
                type: 'Saída Antecipada',
                reason: 'Autorização Rápida (Via Painel)',
                authorizer: coordinator.name, // Self-authorized
                authorizerRelation: 'Coordenação',
                studentId: student.id,
                studentCode: student.code,
                studentName: student.name,
                studentGrade: student.gradeLevel,
                studentClass: student.schoolClass,
                studentShift: student.shift,
                unit: currentUnit,
                coordinatorId: coordinator.id,
                coordinatorName: coordinator.name,
                timestamp: new Date().toISOString()
            };

            const docRef = await db.collection('accessRecords').add(accessRecord);

            const releaseRecord = {
                studentId: student.id,
                studentName: student.name,
                studentCode: student.code,
                gradeLevel: student.gradeLevel,
                schoolClass: student.schoolClass,
                unit: currentUnit,
                timestamp: new Date().toISOString(),
                coordinatorId: coordinator.id,
                coordinatorName: coordinator.name,
                status: 'pending', // Pending gatekeeper scan
                linkedAccessRecordId: docRef.id, // LINKED!
                reason: 'Autorização Rápida',
                studentPhoto: student.photoUrl || null,
                shift: student.shift || null
            };

            await db.collection('authorized_releases').add(releaseRecord);
            alert("Saída autorizada! O porteiro já pode visualizar na lista de liberação.");

            // Refresh list if needed
            loadAccessRecords();

            if (onCreateNotification) {
                await onCreateNotification(
                    "Saída Autorizada",
                    "A coordenação autorizou sua saída antecipada. Procure a portaria.",
                    student.id,
                    undefined
                );
            }
        } catch (error) {
            console.error("Error authorizing departure:", error);
            alert("Erro ao autorizar saída.");
        }
    };

    const resetCrmForm = () => {
        setCrmForm({
            date: new Date().toISOString().split('T')[0],
            status: 'Pendente',
            topic: '',
            agreements: '',
            followUpDate: ''
        });
        setCrmSelectedStudent(null);
        setCrmStudentSearch('');
        setCrmMatchingStudents([]);
    };

    const toggleCrmStatus = async (attendance: PedagogicalAttendance) => {
        const newStatus = attendance.status === 'Pendente' ? 'Concluído' : 'Pendente';
        try {
            await db.collection('pedagogical_attendances').doc(attendance.id).update({
                status: newStatus
            });
            setCrmAttendances(prev => prev.map(a => a.id === attendance.id ? { ...a, status: newStatus } : a));
        } catch (error) {
            console.error("Error toggling CRM status:", error);
        }
    };

    const handleDeleteCrmAttendance = async (id: string) => {
        if (!window.confirm("Tem certeza que deseja excluir este registro de atendimento?")) return;

        try {
            await db.collection('pedagogical_attendances').doc(id).delete();
            setCrmAttendances(prev => prev.filter(a => a.id !== id));
        } catch (error) {
            console.error("Error deleting CRM attendance:", error);
            alert("Erro ao excluir atendimento.");
        }
    };

    const filteredCrmAttendances = useMemo(() => {
        return crmAttendances.filter(a => {
            const matchesSearch = a.studentName.toLowerCase().includes(crmSearch.toLowerCase()) ||
                a.topic.toLowerCase().includes(crmSearch.toLowerCase());
            const matchesStatus = crmStatusFilter === 'all' || a.status === crmStatusFilter;
            return matchesSearch && matchesStatus;
        });
    }, [crmAttendances, crmSearch, crmStatusFilter]);

    const handleMarkAllAsRead = async () => {
        if (!onDeleteNotification || !notifications) return;
        const unread = notifications.filter(n => !n.read);
        if (unread.length === 0) return;
        
        await Promise.all(unread.map(n => onDeleteNotification(n.id)));
        setShowNotifications(false);
    };

    return (
        <div className="min-h-screen bg-gray-100 flex justify-center md:items-center md:py-8 md:px-4 p-0 font-sans transition-all duration-500 ease-in-out print:min-h-0 print:h-auto print:bg-white print:p-0 print:block print:overflow-visible">
            <div className={`w-full bg-white md:rounded-3xl rounded-none shadow-2xl overflow-hidden relative min-h-screen md:min-h-[600px] flex flex-col transition-all duration-500 ease-in-out ${activeTab === 'menu' ? 'max-w-2xl' :
                (activeTab === 'occurrences' || activeTab === 'messages' || activeTab === 'announcements') ? 'max-w-3xl' :
                    'max-w-5xl'
                } print:min-h-0 print:h-auto print:shadow-none print:rounded-none print:max-w-none print:overflow-visible print:w-full print:inline-block`}>

                {/* MAIN CONTENT */}
                <main className="flex-1 w-full p-4 md:p-8 bg-gray-50/50 overflow-y-auto print:p-0 print:overflow-visible print:bg-white">

                    {/* Welcome Card with inline header info */}
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-5 mb-6 print:hidden">
                        <div className="flex flex-col gap-4">
                            
                            {/* TOP ROW: LOGO & ACTIONS */}
                            <div className="flex items-center justify-between pb-4 border-b border-gray-100 relative">
                                {/* LOGO */}
                                <div className="flex items-center gap-2 sm:gap-3">
                                    {activeTab !== 'menu' && (
                                        <button
                                            onClick={() => setActiveTab('menu')}
                                            className="p-1.5 sm:p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-600 shrink-0"
                                            title="Voltar ao Menu"
                                        >
                                            <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                                            </svg>
                                        </button>
                                    )}
                                    <div className="h-8 sm:h-10 w-auto shrink-0">
                                        <SchoolLogo className="!h-full w-auto" />
                                    </div>
                                    <div className="flex flex-col justify-center pl-2 sm:pl-3 border-l-2 border-gray-100">
                                        <span className="text-[8px] sm:text-[9px] text-orange-600 font-bold uppercase tracking-[0.15em] leading-none mb-1">Aplicativo</span>
                                        <h1 className="text-sm sm:text-lg font-bold text-blue-950 tracking-tight leading-none">Meu Expansivo</h1>
                                        <span className="text-[7px] sm:text-[8px] text-blue-950/60 font-bold uppercase tracking-wider leading-none mt-1">Portal do Coordenador</span>
                                    </div>
                                </div>

                                {/* ACTIONS */}
                                <div className="flex items-center gap-2 sm:gap-3">
                                    <button
                                        onClick={() => setShowNotifications(!showNotifications)}
                                        className="p-2 sm:p-2.5 text-gray-600 hover:text-blue-600 transition-all hover:bg-blue-50 rounded-full relative"
                                    >
                                        <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>
                                        {(messages.filter(m => m.status === 'new').length + notifications.filter(n => !n.read).length) > 0 && (
                                            <span className="absolute top-0 right-0 sm:top-1 sm:right-1 bg-orange-600 text-white text-[9px] sm:text-[10px] font-bold min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 flex items-center justify-center rounded-full border-2 border-white shadow-sm">
                                                {messages.filter(m => m.status === 'new').length + notifications.filter(n => !n.read).length}
                                            </span>
                                        )}
                                    </button>

                                    <Button
                                        variant="secondary"
                                        onClick={onLogout}
                                        className="text-[10px] sm:text-sm font-bold py-1.5 px-3 sm:py-2 sm:px-6 h-8 sm:h-11 rounded-lg sm:rounded-xl shadow-sm border-gray-200"
                                    >
                                        Sair
                                    </Button>
                                </div>

                                {/* NOTIFICATION MODAL */}
                                {showNotifications && (
                                    <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden ring-1 ring-black ring-opacity-5 animate-in fade-in zoom-in-95 duration-200">
                                        <div className="p-3 bg-blue-50/50 border-b border-blue-100 flex justify-between items-center backdrop-blur-sm">
                                            <div className="flex items-center gap-2">
                                                <h4 className="font-bold text-blue-950 text-xs uppercase tracking-wider">Notificações</h4>
                                                {notifications.filter(n => !n.read).length > 0 && (
                                                    <button 
                                                        onClick={handleMarkAllAsRead} 
                                                        className="text-[10px] bg-blue-100 hover:bg-blue-200 text-blue-800 px-2 py-0.5 rounded font-medium transition-colors"
                                                        title="Marcar todas como lidas"
                                                    >
                                                        Marcar todas como lidas
                                                    </button>
                                                )}
                                            </div>
                                            <button onClick={() => setShowNotifications(false)} className="text-gray-400 hover:text-blue-800 transition-colors p-1 hover:bg-gray-100 rounded-full">
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <div className="max-h-64 overflow-y-auto">
                                            {/* COORDINATOR NOTIFICATIONS */}
                                            {notifications.filter(n => !n.read).map(notif => (
                                                <div 
                                                    key={notif.id} 
                                                    className="p-3 border-b border-gray-50 bg-blue-50/20 hover:bg-blue-50 transition-colors cursor-pointer group"
                                                    onClick={() => {
                                                        setActiveTab('announcements');
                                                        onDeleteNotification?.(notif.id);
                                                        setShowNotifications(false);
                                                    }}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <div className="p-1.5 bg-blue-100 text-blue-600 rounded-lg">
                                                            <Megaphone className="w-3 h-3" />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-xs font-bold text-gray-800 leading-tight mb-0.5">{notif.title}</p>
                                                            <p className="text-[10px] text-gray-500 line-clamp-1">{notif.message.replace(/<[^>]*>?/gm, '')}</p>
                                                            <p className="text-[9px] text-gray-400 mt-1">{new Date(notif.timestamp).toLocaleDateString()} às {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                        </div>
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); onDeleteNotification?.(notif.id); }} 
                                                            className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}

                                            {messages.filter(m => m.status === 'new').length > 0 ? (
                                                messages.filter(m => m.status === 'new').map(msg => (
                                                    <div
                                                        key={msg.id}
                                                        className="p-3 border-b border-gray-50 hover:bg-blue-50/50 cursor-pointer transition-colors"
                                                        onClick={() => {
                                                            setActiveTab('messages');
                                                            setMessageFilter('new');
                                                            setShowNotifications(false);
                                                        }}
                                                    >
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-[10px] font-bold">
                                                                <User className="w-3 h-3" />
                                                            </div>
                                                            <span className="font-bold text-xs text-gray-700 truncate flex-1">{msg.studentName}</span>
                                                            <span className="text-[9px] text-gray-400 whitespace-nowrap">{new Date(msg.timestamp).toLocaleDateString()}</span>
                                                        </div>
                                                        <p className="text-xs text-gray-500 line-clamp-2 pl-8">
                                                            {msg.content && msg.content.includes(']') ? msg.content.substring(msg.content.indexOf(']') + 1).trim() : (msg.content || '(Sem conteúdo)')}
                                                        </p>
                                                    </div>
                                                ))
                                            ) : (
                                                notifications.filter(n => !n.read).length === 0 && (
                                                    <div className="p-8 text-center text-gray-400 text-xs italic">
                                                        Nenhuma notificação nova.
                                                    </div>
                                                )
                                            )}
                                        </div>
                                        <div className="p-2 bg-gray-50 border-t border-gray-100 text-center">
                                            <button
                                                className="text-[10px] font-bold text-blue-600 hover:text-blue-800 uppercase tracking-wider"
                                                onClick={() => {
                                                    setActiveTab('messages');
                                                    setShowNotifications(false);
                                                }}
                                            >
                                                Ver Todas as Mensagens
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* MIDDLE ROW: PROFILE & SEARCH */}
                            <div className="flex flex-col md:flex-row md:flex-wrap md:items-center justify-between gap-4 sm:gap-6">
                                {/* PROFILE INFO */}
                                <div className="flex items-center gap-4 min-w-0">
                                    {coordinator.photoUrl ? (
                                        <div 
                                            className="w-[72px] h-24 rounded-lg overflow-hidden border-2 border-blue-100 shadow-sm flex-shrink-0 bg-gray-50 cursor-zoom-in"
                                            onClick={() => setZoomedPhoto({ 
                                                url: coordinator.photoUrl!, 
                                                name: coordinator.name,
                                                title: getCoordinatorTitle(coordinator.gender, coordinator.role, coordinator.unit)
                                            })}
                                        >
                                            <img src={coordinator.photoUrl} alt={coordinator.name} className="w-full h-full object-cover" />
                                        </div>
                                    ) : (
                                        <div className="w-[72px] h-24 rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 flex-shrink-0 border-2 border-white shadow-sm overflow-hidden">
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-14 h-14">
                                                <path fillRule="evenodd" d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z" clipRule="evenodd" />
                                            </svg>
                                        </div>
                                    )}
                                    <div className="flex flex-col min-w-0">
                                        <span className="font-extrabold text-gray-900 text-lg sm:text-xl leading-tight truncate mb-1">{coordinator.name}</span>
                                        <span className="bg-blue-100 text-[#1e3a8a] text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-widest mb-2 self-start truncate max-w-full">
                                            {getCoordinatorTitle(coordinator.gender, coordinator.role, coordinator.unit)}
                                        </span>
                                        {coordinator.unit && (
                                            <div className="flex flex-wrap items-center gap-2">
                                                {coordinator.unit !== 'all' && (
                                                    <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded uppercase tracking-wider">
                                                        {UNIT_LABELS[currentUnit as SchoolUnit] || currentUnit}
                                                    </span>
                                                )}
                                                {coordinator.unit === 'all' && (
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[9px] font-bold text-blue-900 uppercase tracking-widest opacity-60">Unidade:</span>
                                                        <select
                                                            value={currentUnit}
                                                            onChange={(e) => setCurrentUnit(e.target.value)}
                                                            className="text-xs font-bold text-blue-950 bg-blue-50 border border-blue-100 rounded-lg px-2 py-1 focus:outline-none"
                                                        >
                                                            {Object.entries(UNIT_LABELS).map(([unit, label]) => (
                                                                <option key={unit} value={unit}>{label}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}
                                                {coordinator.segment && (
                                                    <div className="flex items-center gap-2">
                                                        <span className="hidden xs:block w-1 h-1 rounded-full bg-gray-300"></span>
                                                        <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded uppercase tracking-wider">
                                                            {coordinator.segment === CoordinationSegment.INFANTIL_FUND1 ? 'Infantil & Fund. I' :
                                                                coordinator.segment === CoordinationSegment.FUND2_MEDIO ? 'Fund. II & Médio' : 'Geral'}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* SEARCH BAR */}
                                <div className="relative w-full md:w-auto md:min-w-[420px] md:max-w-2xl md:flex-1 md:self-end">
                                    <div className="relative group flex flex-col sm:flex-row gap-3">
                                        <div className="relative flex-1">
                                            <input
                                                type="text"
                                                placeholder="Buscar boletim por código ou nome"
                                                value={reportSearchTerm}
                                                onChange={(e) => {
                                                    setReportSearchTerm(e.target.value);
                                                    setReportSearchDropdownOpen(true);
                                                }}
                                                onFocus={() => setReportSearchDropdownOpen(true)}
                                                className="w-full pl-11 pr-11 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-500 transition-all focus:bg-white shadow-sm group-hover:border-gray-300"
                                            />
                                            <svg className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                                            {reportSearchTerm && (
                                                <button onClick={() => setReportSearchTerm('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        <button 
                                            onClick={() => setActiveTab('grade_report')}
                                            className="p-3.5 px-6 bg-blue-950 text-white rounded-2xl hover:bg-black transition-all shadow-sm flex items-center justify-center gap-3 group/btn flex-shrink-0 w-full sm:w-auto"
                                            title="Relatório de Notas por Série"
                                        >
                                            <ClipboardList className="w-5 h-5 group-hover/btn:scale-110 transition-transform" />
                                            <span className="text-[10px] font-bold uppercase tracking-wider">Relatórios de Notas/Desenv.</span>
                                        </button>
                                    </div>

                                    {/* Dropdown Resultados */}
                                    {reportSearchDropdownOpen && reportSearchTerm.length >= 3 && (
                                        <div className="absolute left-0 right-0 mt-3 bg-white rounded-2xl shadow-2xl border border-gray-100 z-[100] max-h-96 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                                            <div className="p-3 bg-gray-50/50 border-b border-gray-100">
                                                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">Resultados da busca</span>
                                            </div>
                                            {filteredReportStudents.length > 0 ? (
                                                <ul className="py-2">
                                                    {filteredReportStudents.map(student => (
                                                        <li
                                                            key={student.id}
                                                            onClick={() => {
                                                                setSelectedReportStudent(student);
                                                                setReportModalOpen(true);
                                                                setReportSearchDropdownOpen(false);
                                                                setReportSearchTerm('');
                                                            }}
                                                            className="px-4 py-3 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0 text-left group"
                                                        >
                                                            <div className="flex flex-col">
                                                                <p className="text-sm font-bold text-gray-800 group-hover:text-blue-700 transition-colors truncate">{student.name}</p>
                                                                <p className="text-[11px] text-gray-500 truncate mt-0.5">{student.code} • {student.gradeLevel} • {student.schoolClass}</p>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <div className="p-8 text-center flex flex-col items-center gap-2">
                                                    <div className="p-3 bg-gray-100 rounded-full text-gray-400">
                                                        <User className="w-6 h-6" />
                                                    </div>
                                                    <p className="text-sm text-gray-500">Nenhum aluno encontrado para "{reportSearchTerm}"</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* MESSAGE ROW */}
                            <div className="flex flex-col gap-3 mt-2">
                                {/* Welcome Message */}
                                <p className="text-gray-600 text-sm max-w-2xl px-1">
                                    {activeTab === 'menu'
                                        ? "Selecione uma opção para gerenciar as atividades pedagógicas da unidade."
                                        : activeTab === 'lost_found'
                                            ? "Gerencie os itens achados e perdidos e registre novas entradas."
                                            : activeTab === 'approvals'
                                                ? "Utilize os filtros abaixo para localizar e aprovar notas pendentes."
                                                : activeTab === 'grade_entry'
                                                    ? "Lance notas que faltam ou corrija notas já lançadas. Toda alteração fica registrada no histórico."
                                                : activeTab === 'occurrences'
                                                    ? "Gerencie o histórico e registre novas ocorrências disciplinares."
                                                    : activeTab === 'messages'
                                                        ? "Gerencie as mensagens e feedbacks enviados pelos alunos."
                                                        : activeTab === 'announcements'
                                                            ? "Crie e gerencie comunicados direcionados para alunos, pais e professores."
                                                            : activeTab === 'calendar'
                                                                ? "Calendário letivo da unidade."
                                                                : null
                                    }
                                </p>
                            </div>
                        </div>
                    </div>


                    {/* MENU GRID (activeTab === 'menu') */}
                    {activeTab === 'menu' && (
                        <div className="animate-fade-in-up grid grid-cols-2 gap-4 mb-8">
                            {coordinator.unit !== 'all' && (
                                <button
                                    onClick={() => setActiveTab('approvals')}
                                    className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                >
                                    <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                        <Search className="w-6 h-6 text-blue-950" />
                                    </div>
                                    <h3 className="font-bold text-gray-800 text-sm text-center">Pendências de Notas</h3>
                                </button>
                            )}

                            {coordinator.unit !== 'all' && (
                                <button
                                    onClick={() => setActiveTab('grade_entry')}
                                    className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                >
                                    <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                        <Edit className="w-6 h-6 text-blue-950" />
                                    </div>
                                    <h3 className="font-bold text-gray-800 text-sm text-center">Lançar / Corrigir Notas</h3>
                                </button>
                            )}

                            <button
                                onClick={() => { setActiveTab('occurrences'); /* Prepare Occurrences? */ }}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <ClipboardList className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Ocorrências</h3>
                            </button>

                            <button
                                onClick={() => setActiveTab('announcements')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <Bell className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Comunicados</h3>
                            </button>

                            <button
                                onClick={() => setActiveTab('attendance')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <Users className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Frequência</h3>
                            </button>



                            {/* STUDENT MESSAGES CARD */}
                            <button
                                onClick={() => setActiveTab('messages')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <MessageSquare className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Mensagens do Aluno</h3>
                                {messages.filter(m => m.status === 'new').length > 0 && (
                                    <span className="absolute top-4 right-4 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg animate-pulse">
                                        {messages.filter(m => m.status === 'new').length}
                                    </span>
                                )}
                            </button>

                            <button
                                onClick={() => setActiveTab('calendar')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <CalendarIcon className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Calendário Escolar</h3>
                            </button>

                            {/* GRADE HORÁRIA CARD */}
                            <button
                                onClick={() => setActiveTab('schedule')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <Clock className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Grade Horária</h3>
                            </button>

                            {/* CRM / ATENDIMENTOS CARD */}
                            <button
                                onClick={() => setActiveTab('crm')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <HeartHandshake className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Atendimentos (CRM)</h3>
                            </button>

                            {/* ACCESS CONTROL CARD */}
                            {coordinator.unit !== 'all' && (
                                <button
                                    onClick={() => setActiveTab('access_control')}
                                    className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                >
                                    <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                        <LogOut className="w-6 h-6 text-blue-950" />
                                    </div>
                                    <h3 className="font-bold text-gray-800 text-sm text-center">Controle de Acessos</h3>
                                </button>
                            )}

                            {/* LOST AND FOUND CARD */}
                            {coordinator.unit !== 'all' && (
                                <button
                                    onClick={() => setActiveTab('lost_found')}
                                    className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                                >
                                    <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                        <Package className="w-6 h-6 text-blue-950" />
                                    </div>
                                    <h3 className="font-bold text-gray-800 text-sm text-center">Achados e Perdidos</h3>
                                    {claimedCount > 0 && (
                                        <span className="absolute top-4 right-4 bg-orange-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg animate-pulse">
                                            {claimedCount}
                                        </span>
                                    )}
                                </button>
                            )}

                            {/* PHOTOGRAPHER DEMANDS CARD */}
                            <button
                                onClick={() => setActiveTab('photographer_demands')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <Camera className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Solicitar Fotógrafo</h3>
                            </button>

                            {/* AGENDA REPORT CARD */}
                            <button
                                onClick={() => setActiveTab('agenda_report')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <BookCheck className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Relatório de Agendas</h3>
                            </button>

                            {/* ABSENCE REPORT CARD */}
                            <button
                                onClick={() => setActiveTab('absence_report')}
                                className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                            >
                                <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                    <ClipboardList className="w-6 h-6 text-blue-950" />
                                </div>
                                <h3 className="font-bold text-gray-800 text-sm text-center">Relatório de Faltas</h3>
                            </button>
                        </div>
                    )}

                    {/* APPROVALS VIEW (activeTab === 'approvals') */}
                    {activeTab === 'approvals' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8 animate-fade-in-up">

                            {/* Informative Banner: Coordinator Approval Message */}
                            {gradeApprovalMessage && (
                                <div className="mb-5 flex items-start gap-3 p-4 bg-blue-50 border border-blue-300 rounded-xl shadow-sm">
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-blue-200 flex items-center justify-center text-blue-700">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-1">Orientações para Aprovação</p>
                                        <p className="text-sm text-blue-900 leading-relaxed whitespace-pre-wrap">{gradeApprovalMessage}</p>
                                    </div>
                                </div>
                            )}

                            <div className="w-full">
                                <Button
                                    onClick={handleFetchPendingGrades}
                                    disabled={loading}
                                    className="w-full py-4 text-lg !bg-blue-950 hover:!bg-black shadow-xl text-white font-bold rounded-xl transition-all transform hover:scale-[1.01]"
                                >
                                    {loading ? 'Carregando...' : '🔍 Buscar Todas as Pendências'}
                                </Button>
                            </div>

                        </div>
                    )}

                    {/* RESULTS AREA (Only for Approvals) */}
                    {activeTab === 'approvals' && pendingGradesStudents.length === 0 && !loading && (
                        <div className="text-center py-12 bg-white rounded-2xl border border-gray-200 border-dashed animate-fade-in-up">
                            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-blue-950/10 text-blue-950 mb-4">
                                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            </div>
                            <h3 className="text-lg font-medium text-gray-900">Tudo em dia!</h3>
                            <p className="text-gray-500 mt-1 max-w-sm mx-auto">Nenhuma pendência encontrada para os filtros selecionados.</p>
                        </div>
                    )}

                    {/* QUICK FILTERS BAR (Only for Approvals) */}
                    {activeTab === 'approvals' && pendingGradesStudents.length > 0 && (
                        <div className="mb-6 bg-gray-50/50 p-4 rounded-xl border border-gray-100 animate-fade-in-up">
                            <div className="flex flex-wrap gap-4 items-end">

                                {/* BIMESTER FILTER */}
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Filtrar por Bimestre</label>
                                    <select
                                        value={quickBimesterFilter}
                                        onChange={(e) => setQuickBimesterFilter(e.target.value === 'all' || e.target.value === 'final' ? e.target.value : Number(e.target.value))}
                                        className="p-2.5 bg-white border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none shadow-sm min-w-[140px]"
                                    >
                                        <option value="all">Todos os Bimestres</option>
                                        <option value={1}>1º Bimestre</option>
                                        <option value={2}>2º Bimestre</option>
                                        <option value={3}>3º Bimestre</option>
                                        <option value={4}>4º Bimestre</option>
                                        <option value="final">Prova Final</option>
                                    </select>
                                </div>

                                {/* CLASS FILTER (Turma) */}
                                {uniqueClasses.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Filtrar por Turma</label>
                                        <select
                                            value={quickClassFilter}
                                            onChange={(e) => setQuickClassFilter(e.target.value)}
                                            className="p-2.5 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:ring-2 focus:ring-blue-950 outline-none shadow-sm min-w-[120px]"
                                        >
                                            <option value="all">Todas</option>
                                            {uniqueClasses.map(cls => (
                                                <option key={cls} value={cls}>{cls}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {/* SHIFT FILTER (Turno) */}
                                {uniqueShifts.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Filtrar por Turno</label>
                                        <select
                                            value={quickShiftFilter}
                                            onChange={(e) => setQuickShiftFilter(e.target.value)}
                                            className="p-2.5 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:ring-2 focus:ring-blue-950 outline-none shadow-sm min-w-[150px]"
                                        >
                                            <option value="all">Todos os Turnos</option>
                                            {uniqueShifts.map(s => (
                                                <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {/* GRADE FILTER (Série) */}
                                {uniqueGrades.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Filtrar por Série</label>
                                        <select
                                            value={quickGradeFilter}
                                            onChange={(e) => setQuickGradeFilter(e.target.value)}
                                            className="p-2.5 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:ring-2 focus:ring-blue-950 outline-none shadow-sm min-w-[250px]"
                                        >
                                            <option value="all">Todas as Séries</option>
                                            {uniqueGrades.map(grade => (
                                                <option key={grade} value={grade}>{grade}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {/* SUBJECT FILTER (Disciplina) */}
                                {uniqueSubjects.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Filtrar por Disciplina</label>
                                        <select
                                            value={quickSubjectFilter}
                                            onChange={(e) => setQuickSubjectFilter(e.target.value)}
                                            className="p-2.5 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:ring-2 focus:ring-blue-950 outline-none shadow-sm min-w-[200px]"
                                        >
                                            <option value="all">Todas as Disciplinas</option>
                                            {uniqueSubjects.map(sub => (
                                                <option key={sub} value={sub}>{SUBJECT_LABELS[sub] || sub}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {(quickClassFilter !== 'all' || quickGradeFilter !== 'all' || quickShiftFilter !== 'all' || quickSubjectFilter !== 'all' || quickBimesterFilter !== 'all') && (
                                    <button
                                        onClick={() => {
                                            setQuickClassFilter('all');
                                            setQuickGradeFilter('all');
                                            setQuickShiftFilter('all');
                                            setQuickSubjectFilter('all');
                                            setQuickBimesterFilter(getTodayBimester());
                                        }}
                                        className="mb-1 text-blue-950 text-xs font-bold hover:text-blue-900 underline px-2 transition-colors"
                                    >
                                        Limpar Filtros
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* EMPTY STATE FOR FILTER (Only for Approvals) */}
                    {activeTab === 'approvals' && filteredDisplayStudents.length === 0 && pendingGradesStudents.length > 0 && (
                        <div className="text-center py-12 bg-gray-50 rounded-xl border border-gray-200 border-dashed mb-6 animate-fade-in-up">
                            <p className="text-gray-500 italic">Nenhum aluno encontrado com os filtros selecionados.</p>
                            <button onClick={() => { setQuickClassFilter('all'); setQuickGradeFilter('all'); setQuickShiftFilter('all'); setQuickSubjectFilter('all'); }} className="text-blue-950 font-bold text-sm mt-2 hover:underline">Limpar filtros</button>
                        </div>
                    )}

                    {activeTab === 'approvals' && (
                        <div className="space-y-6">
                            {filteredDisplayStudents.slice(0, visibleStudentsCount).map((student: any) => {
                                let grades = pendingGradesMap[student.id] || [];
                                if (quickSubjectFilter !== 'all') {
                                    grades = grades.filter(g => g.subject === quickSubjectFilter);
                                }
                                if (grades.length === 0) return null;

                                return (
                                    <div key={student.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in-up">
                                        <div className="p-4 bg-blue-50 border-b border-blue-100 flex justify-between items-center">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-blue-200 flex items-center justify-center text-blue-950 font-bold text-sm">
                                                    {student.name.substring(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-gray-800">{student.name}</h3>
                                                    <div className="flex gap-2 text-xs text-gray-600">
                                                        <span className="bg-white px-2 py-0.5 rounded border border-gray-200">{student.code}</span>
                                                        <span className="bg-white px-2 py-0.5 rounded border border-gray-200">{student.gradeLevel}</span>
                                                        <span className="bg-white px-2 py-0.5 rounded border border-gray-200">{student.schoolClass}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-xs font-bold text-blue-950 bg-blue-100 px-3 py-1 rounded-full">
                                                {grades.length} Pendência(s)
                                            </div>
                                        </div>
                                        <div className="p-0">
                                            <div className="overflow-x-auto pb-2">
                                                <table className="w-full text-[11px] md:text-xs text-left border-collapse border border-gray-200">
                                                    <thead className="bg-gray-50 text-gray-500 border-b border-gray-300">
                                                        <tr>
                                                            <th rowSpan={2} className="px-2 py-2 font-bold uppercase border-r border-gray-300 w-32 sticky left-0 bg-gray-50 z-10 shadow-sm text-[10px] md:text-xs">DISC.</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-extrabold uppercase border-r border-gray-300 bg-gray-50/50 text-[9px] md:text-xs text-gray-400 w-12" title="Carga Horária Prevista">C.H.<br />PREV</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-extrabold uppercase border-r border-gray-300 bg-gray-50/50 text-[9px] md:text-xs text-gray-400 w-12" title="Carga Horária Ministrada">C.H.<br />MIN</th>
                                                            {[1, 2, 3, 4].map(num => (
                                                                <th key={num} colSpan={6} className="px-1 py-1 text-center font-bold uppercase border-r border-gray-300">
                                                                    {num}º BIM
                                                                </th>
                                                            ))}
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold uppercase border-r border-gray-300">MÉD.<br />ANUAL</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold text-amber-700 uppercase border-r border-gray-300 bg-amber-50">PROV.<br />FINAL</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold text-blue-900 uppercase border-r border-gray-300 bg-blue-50">MÉD.<br />FINAL</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold uppercase">F</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold uppercase">FREQ.<br />(%)</th>
                                                            <th rowSpan={2} className="px-1 py-1 text-center font-bold uppercase">SITUAÇÃO</th>
                                                            <th rowSpan={2} className="px-2 py-2 text-center font-bold uppercase w-10 bg-blue-50">
                                                                <div className="flex flex-col items-center gap-1">
                                                                    <span className="text-[9px] text-blue-900">SEL.</span>
                                                                    <SelectAllCheckbox
                                                                        studentId={student.id}
                                                                        gradeIds={grades.map(g => g.id)}
                                                                        storeRef={gradeSelectionRef}
                                                                        onToggleAll={handleToggleSelectAll}
                                                                    />
                                                                </div>
                                                            </th>
                                                        </tr>
                                                        <tr className="bg-gray-100 text-[10px]">
                                                            {[1, 2, 3, 4].map(num => (
                                                                <React.Fragment key={num}>
                                                                    <th className="px-0.5 py-1 text-center border-r border-gray-300 font-semibold w-7" title="Nota">N{num}</th>
                                                                    <th className="px-0.5 py-1 text-center border-r border-gray-300 font-semibold w-7" title="Recuperação">R{num}</th>
                                                                    <th className="px-0.5 py-1 text-center border-r border-gray-300 font-bold bg-gray-200 w-7" title="Média">M{num}</th>
                                                                    <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold w-8 md:w-10" title="Faltas">F{num}</th>
                                                                    <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold w-10 md:w-12" title="Frequência">%</th>
                                                                    <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold w-10 md:w-12 text-gray-400 bg-gray-50/50" title="Carga Horária Ministrada">Min.</th>
                                                                </React.Fragment>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {(() => {
                                                            const currentYear = new Date().getFullYear();
                                                            const calendarBim = getDynamicBimester(new Date().toLocaleDateString('en-CA'), academicSettings);
                                                            const maxDataBim = approvalsMaxDataBim;
                                                            const elapsedBimesters = Math.max(calendarBim, maxDataBim);
                                                            const isYearFinished = academicSettings?.bimesters?.find((b: any) => b.number === 4) ? (new Date().toLocaleDateString('en-CA') > academicSettings.bimesters.find((b: any) => b.number === 4).endDate) : false;

                                                            const subjectsInCurriculum = getCurriculumSubjects(student.gradeLevel || "");
                                                            const studentAttendance = attendanceByStudent[student.id] || [];

                                                            // 1. Matérias existentes
                                                            const existingGrades = (grades || [])
                                                                .filter(g => subjectsInCurriculum.length === 0 || subjectsInCurriculum.includes(g.subject))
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

                                                            // 2. Apenas ordenar os existentes (não preencher faltantes)
                                                            let finalGrades: any[] = [...existingGrades];
                                                            if (subjectsInCurriculum.length > 0) {
                                                                finalGrades.sort((a, b) => subjectsInCurriculum.indexOf(a.subject) - subjectsInCurriculum.indexOf(b.subject));
                                                            }

                                                            return (
                                                                <>
                                                                    {finalGrades.map(grade => {
                                                                        const isRecFinalPending = grade.recuperacaoFinal !== null && grade.recuperacaoFinal !== undefined && grade.recuperacaoFinalApproved !== true;
                                                                        const studentGradeId    = (student as any).gradeId || '';
                                                                        const studentGradeLevel = student.gradeLevel || '';
                                                                        const tName =
                                                                            (studentGradeId    && subjectTeacherMap[`${grade.subject}::${studentGradeId}`]) ||
                                                                            (studentGradeLevel && subjectTeacherMap[`${grade.subject}::${studentGradeLevel}`]) ||
                                                                            teachersMap[grade.teacherId || ''] ||
                                                                            grade.teacherName ||
                                                                            'N/A';

                                                                        // Calculate Workload (Aligned with StudentDashboard)
                                                                        let weeklyClasses = 0;
                                                                        let foundDynamic = false;
                                                                        if (matrices) {
                                                                            const gradeEntry = Object.values(ACADEMIC_GRADES).find(g =>
                                                                                student.gradeLevel === g.label ||
                                                                                student.gradeLevel.includes(g.label) ||
                                                                                (g.label.includes('Ano') && student.gradeLevel.includes(g.label))
                                                                            );
                                                                            const targetGradeId = gradeEntry ? gradeEntry.id : '';
                                                                            const matchingMatrix = matrices.find(m =>
                                                                                m.unit === student.unit &&
                                                                                m.shift === student.shift &&
                                                                                (m.gradeId === targetGradeId || m.gradeId === student.gradeLevel)
                                                                            );
                                                                            if (matchingMatrix) {
                                                                                const ms = matchingMatrix.subjects.find(s => s.id === grade.subject);
                                                                                if (ms) { weeklyClasses = ms.weeklyHours; foundDynamic = true; }
                                                                            }
                                                                        }
                                                                        if (!foundDynamic && academicSubjects) {
                                                                            const ds = academicSubjects.find(s => s.id === grade.subject);
                                                                            if (ds?.weeklyHours) {
                                                                                const k = Object.keys(ds.weeklyHours).find(key => student.gradeLevel.includes(key));
                                                                                if (k) { weeklyClasses = ds.weeklyHours[k]; foundDynamic = true; }
                                                                            }
                                                                        }
                                                                        if (!foundDynamic) {
                                                                            let levelKey = student.gradeLevel.includes('Fundamental II') ? 'Fundamental II' : (student.gradeLevel.includes('Ensino Médio') || student.gradeLevel.includes('Série')) ? 'Ensino Médio' : 'Fundamental I';
                                                                            weeklyClasses = (CURRICULUM_MATRIX[levelKey] || {})[grade.subject] || 0;
                                                                        }

                                                                        const academicSubject = academicSubjects?.find(s => s.id === grade.subject);
                                                                        const finalDuration = academicSubject?.classDuration || 60;
                                                                        const annualWorkload = Math.round((weeklyClasses * finalDuration / 60) * 40);
                                                                        const currentYear = new Date().getFullYear();
                                                                        const startOfYear = `${academicSettings?.bimesters?.[0]?.startDate || `${currentYear}-01-01`}`;
                                                                        const todayStr = new Date().toLocaleDateString('en-CA');
                                                                        const b4EndDate = academicSettings?.bimesters?.find((b: any) => b.number === 4)?.endDate || academicSettings?.bimesters?.[3]?.endDate;
                                                                        const effectiveYearEnd = (b4EndDate && todayStr > b4EndDate) ? b4EndDate : todayStr;
                                                                        const workloadSubjectId = academicSubject?.id || grade.subject;

                                                                        const { taught: ministradaWorkload } = calculateTaughtClasses(
                                                                            workloadSubjectId,
                                                                            student.gradeLevel,
                                                                            startOfYear,
                                                                            effectiveYearEnd,
                                                                            student.unit,
                                                                            academicSubjects,
                                                                            classSchedules || [],
                                                                            calendarEvents || [],
                                                                            student.schoolClass,
                                                                            student.shift,
                                                                            matrices
                                                                        );

                                                                        return (
                                                                            <tr key={grade.id} className="hover:bg-blue-50 transition-colors border-b last:border-0 border-gray-200">
                                                                                <td className="px-2 py-2 border-r border-gray-300 sticky left-0 bg-white z-10 shadow-sm">
                                                                                    <div className="font-bold text-gray-700">{academicSubject?.name || SUBJECT_LABELS[grade.subject as keyof typeof SUBJECT_LABELS] || grade.subject}</div>
                                                                                    <div className="text-[9px] text-gray-400 mt-0.5">{tName}</div>
                                                                                </td>
                                                                                <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-12 font-medium bg-gray-50/30">
                                                                                    {formatWorkload(annualWorkload)}
                                                                                </td>
                                                                                <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-12 font-medium bg-gray-50/30">
                                                                                    {formatWorkload(ministradaWorkload)}
                                                                                </td>

                                                                                {['bimester1', 'bimester2', 'bimester3', 'bimester4'].map((key, idx) => {
                                                                                    const bNum = (idx + 1) as 1 | 2 | 3 | 4;
                                                                                    const bData = grade.bimesters[key as keyof typeof grade.bimesters];
                                                                                    const isNotaPending = bData.isNotaApproved === false || (bData.isApproved === false && bData.nota !== null && bData.recuperacao === null);
                                                                                    const isRecPending = bData.isRecuperacaoApproved === false || (bData.isApproved === false && bData.recuperacao !== null);
                                                                                    const cellClass = (pending: boolean) =>
                                                                                        `px-1 py-2 text-center border-r border-gray-300 relative ${pending ? 'bg-yellow-100 font-bold text-yellow-900 ring-1 ring-inset ring-yellow-300' : ''}`;

                                                                                    let currentAbsencesRaw = 0;
                                                                                    let currentAbsencesUnexcused = 0;

                                                                                    studentAttendance.forEach((att) => {
                                                                                        if (att.discipline !== grade.subject) return;
                                                                                        if (att.studentStatus[student.id] === AttendanceStatus.ABSENT) {
                                                                                            if (getDynamicBimester(att.date, academicSettings) === bNum) {
                                                                                                const academicSubject = academicSubjects?.find(s => s.id === grade.subject);
                                                                                                const subjectId = academicSubject?.id;
                                                                                                const isSameUnit = att.unit === student.unit;
                                                                                                const individualCount = att.studentAbsenceCount?.[student.id];
                                                                                                const lessonCount = individualCount !== undefined ? individualCount : (att.lessonCount || 1);
                                                                                                const isExcused = att.studentExcusedAbsences?.[student.id] === true;

                                                                                                let duration = lessonCount;
                                                                                                if (isSameUnit) {
                                                                                                    if (classSchedules && classSchedules.length > 0) {
                                                                                                        if (isClassScheduled(att.date, grade.subject, classSchedules, calendarEvents, student.unit, student.gradeLevel, student.schoolClass, student.shift, subjectId)) {
                                                                                                            duration = getSubjectDurationForDay(att.date, grade.subject, classSchedules, lessonCount, student.gradeLevel, student.schoolClass, calendarEvents, student.unit, student.shift, subjectId);
                                                                                                        } else {
                                                                                                            duration = 0;
                                                                                                        }
                                                                                                    }
                                                                                                }
                                                                                                currentAbsencesRaw += duration;
                                                                                                if (!isExcused) {
                                                                                                    currentAbsencesUnexcused += duration;
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                    });

                                                                                    // Calculate Taught Classes for this bimester (Min)
                                                                                    let bMin = 0;
                                                                                    const isBimesterStarted = bNum <= elapsedBimesters;

                                                                                    if (isBimesterStarted && academicSettings?.bimesters) {
                                                                                        const bimConfig = academicSettings.bimesters.find((b: any) => b.number === bNum);
                                                                                        if (bimConfig) {
                                                                                            const bStart = bimConfig.startDate;
                                                                                            const bEnd = bimConfig.endDate;
                                                                                            const today = new Date().toLocaleDateString('en-CA');
                                                                                            const effectiveEnd = today < bEnd ? today : bEnd;
                                                                                            const { taught } = calculateTaughtClasses(grade.subject, student.gradeLevel, bStart, effectiveEnd, student.unit, academicSubjects, classSchedules, calendarEvents, student.schoolClass, student.shift, matrices);
                                                                                            bMin = taught;
                                                                                        }
                                                                                    }

                                                                                    const freqResult = calculateAttendancePercentage(grade.subject, currentAbsencesUnexcused, student.gradeLevel || "", bNum, academicSubjects, academicSettings, calendarEvents, student.unit, classSchedules, student.schoolClass, student.shift, matrices);
                                                                                    const freqPercent = freqResult ? freqResult.percent : null;
                                                                                    const isLowFreq = freqPercent !== null && freqPercent < 75;

                                                                                    return (
                                                                                        <React.Fragment key={key}>
                                                                                            <td className={cellClass(isNotaPending) + " w-7"}>
                                                                                                {formatGrade(bData.nota)}
                                                                                                {isNotaPending && <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-orange-600 rounded-full animate-pulse" title="Nota Alterada"></span>}
                                                                                            </td>
                                                                                            <td className={cellClass(isRecPending) + " w-7"}>
                                                                                                {formatGrade(bData.recuperacao)}
                                                                                                {isRecPending && <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-orange-600 rounded-full animate-pulse" title="Recuperação Alterada"></span>}
                                                                                            </td>
                                                                                            <td className="px-0.5 py-2 text-center font-bold bg-gray-50 border-r border-gray-300 w-7">
                                                                                                {formatGrade(bData.media)}
                                                                                            </td>
                                                                                            <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-8 md:w-10 relative" title={currentAbsencesRaw > currentAbsencesUnexcused ? `${Math.round(currentAbsencesRaw)} falta(s) registrada(s) (${Math.round(currentAbsencesRaw - currentAbsencesUnexcused)} abonada(s))` : undefined}>
                                                                                                {Math.round(currentAbsencesRaw)}
                                                                                                {currentAbsencesRaw > currentAbsencesUnexcused && <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-green-500 rounded-full" title="Faltas Abonadas no Bimestre"></span>}
                                                                                            </td>
                                                                                            <td className={`px-1 py-1 text-center font-bold border-r border-gray-300 text-[10px] md:text-xs w-10 md:w-12 ${isLowFreq ? 'text-orange-800 bg-orange-100' : 'text-gray-500'}`} title="Frequência">
                                                                                                {isBimesterStarted ? (<span>{freqPercent !== null ? `${Math.round(freqPercent)}%` : '100%'}</span>) : '-'}
                                                                                            </td>
                                                                                            <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-[9px] border-r border-gray-300 w-10 md:w-12 bg-gray-50/50">
                                                                                                {formatWorkload(bMin)}
                                                                                            </td>
                                                                                        </React.Fragment>
                                                                                    );
                                                                                })}

                                                                                <td className="px-1 py-2 text-center font-bold text-gray-700 bg-gray-50 border-r border-gray-300">
                                                                                    {grade.mediaAnual >= 0 ? formatGrade(grade.mediaAnual) : '-'}
                                                                                </td>

                                                                                <td className={`relative px-1 py-2 text-center font-bold text-red-600 border-r border-gray-300 ${isRecFinalPending ? 'bg-yellow-100 ring-inset ring-2 ring-yellow-300' : ''}`}>
                                                                                    {formatGrade(grade.recuperacaoFinal)}
                                                                                    {isRecFinalPending && <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-orange-600 rounded-full animate-pulse" title="Prova Final Pendente"></span>}
                                                                                </td>

                                                                                <td className="px-1 py-2 text-center font-extrabold text-blue-900 bg-blue-50 border-r border-gray-300">
                                                                                    {grade.mediaFinal >= 0 ? formatGrade(grade.mediaFinal) : '-'}
                                                                                </td>
                                                                                {(() => {
                                                                                    let totalAbsencesRaw = 0;
                                                                                    let totalAbsencesUnexcused = 0;

                                                                                    [1, 2, 3, 4].forEach((bNum) => {
                                                                                        if (bNum > elapsedBimesters) return;
                                                                                        studentAttendance.forEach((att) => {
                                                                                            if (att.discipline !== grade.subject) return;
                                                                                            if (att.studentStatus[student.id] === AttendanceStatus.ABSENT) {
                                                                                                if (getDynamicBimester(att.date, academicSettings) === bNum) {
                                                                                                    const subjectId = grade.subject;
                                                                                                    const isSameUnit = att.unit === student.unit;
                                                                                                    const individualCount = att.studentAbsenceCount?.[student.id];
                                                                                                    const lessonCount = individualCount !== undefined ? individualCount : (att.lessonCount || 1);
                                                                                                    const isExcused = att.studentExcusedAbsences?.[student.id] === true;

                                                                                                    let duration = lessonCount;
                                                                                                    if (isSameUnit) {
                                                                                                        if (classSchedules && classSchedules.length > 0) {
                                                                                                            if (isClassScheduled(att.date, grade.subject, classSchedules, calendarEvents, student.unit, student.gradeLevel, student.schoolClass, student.shift, subjectId)) {
                                                                                                                duration = getSubjectDurationForDay(att.date, grade.subject, classSchedules, lessonCount, student.gradeLevel, student.schoolClass, calendarEvents, student.unit, student.shift, subjectId);
                                                                                                            } else {
                                                                                                                duration = 0;
                                                                                                            }
                                                                                                        }
                                                                                                    }
                                                                                                    totalAbsencesRaw += duration;
                                                                                                    if (!isExcused) {
                                                                                                        totalAbsencesUnexcused += duration;
                                                                                                    }
                                                                                                }
                                                                                            }
                                                                                        });
                                                                                    });

                                                                                    const annualFreqResult = calculateAnnualAttendancePercentage(grade.subject, totalAbsencesUnexcused, student.gradeLevel || "", elapsedBimesters, academicSubjects, academicSettings, calendarEvents, student.unit, classSchedules, student.schoolClass, student.shift, matrices);
                                                                                    const annualFreq = annualFreqResult ? annualFreqResult.percent : null;
                                                                                    const isCritical = annualFreq !== null && annualFreq < 75;

                                                                                    return (
                                                                                        <>
                                                                                            <td className="px-1 py-1 text-center font-bold border-r border-gray-300 text-[10px] md:text-xs text-gray-500 relative" title={totalAbsencesRaw > totalAbsencesUnexcused ? `${Math.round(totalAbsencesRaw)} falta(s) registrada(s) (${Math.round(totalAbsencesRaw - totalAbsencesUnexcused)} abonada(s))` : undefined}>
                                                                                                {Math.round(totalAbsencesRaw)}
                                                                                                {totalAbsencesRaw > totalAbsencesUnexcused && <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-green-500 rounded-full" title="Faltas Abonadas no Ano"></span>}
                                                                                            </td>
                                                                                            <td className={`px-1 py-1 text-center font-bold border-r border-gray-300 text-[10px] md:text-xs ${isCritical ? 'text-orange-800 bg-orange-100' : 'text-gray-600'}`}>
                                                                                                <div className="flex flex-col items-center"><span>{annualFreq !== null ? `${Math.round(annualFreq)}%` : '100%'}</span></div>
                                                                                            </td>
                                                                                        </>
                                                                                    );
                                                                                })()}

                                                                                <td className="px-2 py-2 text-center align-middle border-r border-gray-300">
                                                                                    <span className={`inline-block w-full py-0.5 rounded text-[9px] uppercase font-bold border ${grade.situacaoFinal === 'Aprovado' ? 'bg-blue-50 text-blue-950 border-blue-200' :
                                                                                        grade.situacaoFinal === 'Recuperação' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                                                                            (grade.situacaoFinal === 'Cursando' || grade.situacaoFinal === 'Pendente') ? 'bg-gray-50 text-gray-500 border-gray-200' :
                                                                                                'bg-red-50 text-red-700 border-red-200'
                                                                                        }`}>
                                                                                        {grade.situacaoFinal}
                                                                                    </span>
                                                                                </td>

                                                                                <td className="px-2 py-2 text-center bg-blue-50/40">
                                                                                    <div className="flex flex-col items-center gap-1">
                                                                                        <GradeRowCheckbox
                                                                                            gradeId={grade.id}
                                                                                            studentId={student.id}
                                                                                            storeRef={gradeSelectionRef}
                                                                                            onToggle={handleToggleGradeSelection}
                                                                                        />
                                                                                        {coordinator.unit !== 'all' && (
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => setQuickEditTarget({ student, grade })}
                                                                                                className="px-1.5 py-0.5 text-[9px] font-bold uppercase text-blue-900 bg-white border border-blue-200 rounded hover:bg-blue-100 transition-colors"
                                                                                                title="Corrigir e aprovar esta nota"
                                                                                            >
                                                                                                Corrigir
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    })}
                                                                    {(() => {
                                                                        // Use ALL grades for this student to calculate general frequency correctly
                                                                        const allStudentGrades = allStudentGradesMap[student.id] || [];
                                                                        const generalFreq = calculateGeneralFrequency(allStudentGrades, attendanceRecords, student.id, student.gradeLevel || "", academicSubjects, academicSettings, calendarEvents, student.unit, classSchedules, student.schoolClass, student.shift, matrices);
                                                                        return (
                                                                            <tr className="bg-gray-100/80 font-bold border-t-2 border-gray-400">
                                                                                <td colSpan={29} className="px-4 py-2 text-right uppercase tracking-wider text-blue-950 font-extrabold text-[10px]">
                                                                                    FREQUÊNCIA GERAL NO ANO LETIVO:
                                                                                </td>
                                                                                <td className="px-1 py-1 text-center text-blue-900 font-extrabold text-[10px] md:text-sm bg-blue-50/50">
                                                                                    {generalFreq}
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    })()}
                                                                </>
                                                            );
                                                        })()}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                        {/* APPROVE SELECTED BUTTON */}
                                        <StudentApproveFooter
                                            studentId={student.id}
                                            storeRef={gradeSelectionRef}
                                            onApprove={handleApproveSelected}
                                            isApproving={loading}
                                        />
                                    </div>
                                );
                            })}
                            {filteredDisplayStudents.length > visibleStudentsCount && (
                                <div className="flex flex-col items-center gap-2 py-6">
                                    <p className="text-xs text-gray-500">Exibindo {visibleStudentsCount} de {filteredDisplayStudents.length} alunos</p>
                                    <button
                                        onClick={() => setVisibleStudentsCount(c => c + STUDENTS_PAGE_SIZE)}
                                        className="cursor-pointer px-4 py-2 text-xs font-bold text-blue-950 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                    >
                                        Carregar mais alunos
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                    {/* OCCURRENCES VIEW (activeTab === 'occurrences') */}
                    {activeTab === 'occurrences' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-0 md:p-6 mb-8 animate-fade-in-up flex flex-col h-full">

                            {/* View Switcher (New vs History) */}
                            <div className="flex gap-4 border-b border-gray-100 pb-4 px-4 md:px-0 mb-6">
                                <button
                                    onClick={() => { setIsHistoryModalOpen(false); /* Logic to show form */ }}
                                    className={`text-sm font-bold uppercase tracking-wider pb-2 border-b-2 transition-colors ${!isHistoryModalOpen ? 'border-red-600 text-red-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                                >
                                    Nova Ocorrência
                                </button>
                                <button
                                    onClick={() => { setIsHistoryModalOpen(true); handleFetchOccurrenceHistory(); }}
                                    className={`text-sm font-bold uppercase tracking-wider pb-2 border-b-2 transition-colors ${isHistoryModalOpen ? 'border-blue-950 text-blue-950' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                                >
                                    Histórico
                                </button>
                            </div>

                            {!isHistoryModalOpen ? (
                                // RECORD NEW OCCURRENCE FORM
                                <div className="flex-1 overflow-y-auto">
                                    <div className="flex-1 p-0 md:p-4">
                                        {/* Steps Indicator */}
                                        <div className="flex items-center justify-between mb-8 px-4">
                                            {[
                                                { step: 'filters', label: 'Filtros' },
                                                { step: 'select_student', label: 'Seleção' },
                                                { step: 'form', label: 'Detalhes' }
                                            ].map((s, idx) => (
                                                <React.Fragment key={s.step}>
                                                    <div className="flex flex-col items-center gap-2">
                                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${occStep === s.step ? 'bg-red-600 text-white shadow-lg shadow-red-200' :
                                                            (occStep === 'select_student' && idx === 0) || (occStep === 'form' && idx <= 1) ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-400'
                                                            }`}>
                                                            {(occStep === 'select_student' && idx === 0) || (occStep === 'form' && idx <= 1) ? <CheckCircle2 className="w-5 h-5" /> : idx + 1}
                                                        </div>
                                                        <span className={`text-[10px] font-bold uppercase tracking-wider ${occStep === s.step ? 'text-red-600' : 'text-gray-400'}`}>
                                                            {s.label}
                                                        </span>
                                                    </div>
                                                    {idx < 2 && <div className={`flex-1 h-0.5 mx-4 ${(occStep === 'select_student' && idx === 0) || (occStep === 'form' && idx <= 1) ? 'bg-green-500' : 'bg-gray-100'}`}></div>}
                                                </React.Fragment>
                                            ))}
                                        </div>

                                        {/* Step 1: Filters */}
                                        {occStep === 'filters' && (
                                            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Nível de Ensino</label>
                                                        <select
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500 transition-all"
                                                            value={occFilters.level}
                                                            onChange={(e) => setOccFilters({ ...occFilters, level: e.target.value, grade: '' })}
                                                        >
                                                            <option value="">Selecione o nível</option>
                                                            {filteredSegments.map(s => (
                                                                <option key={s.id} value={s.id}>{s.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Série/Ano</label>
                                                        <select
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500 transition-all disabled:opacity-50"
                                                            value={occFilters.grade}
                                                            disabled={!occFilters.level}
                                                            onChange={(e) => setOccFilters({ ...occFilters, grade: e.target.value })}
                                                        >
                                                            <option value="">Selecione a série</option>
                                                            {occFilters.level && academicGrades.filter(g => {
                                                                return g.segmentId === occFilters.level && g.isActive;
                                                            }).map(grade => (
                                                                <option key={grade.id} value={grade.id}>{grade.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Turma</label>
                                                        <select
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500 transition-all"
                                                            value={occFilters.class}
                                                            onChange={(e) => setOccFilters({ ...occFilters, class: (e.target.value as SchoolClass) })}
                                                        >
                                                            <option value="">Selecione a turma</option>
                                                            {SCHOOL_CLASSES_OPTIONS.map(opt => (
                                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Turno</label>
                                                        <select
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500 transition-all"
                                                            value={occFilters.shift}
                                                            onChange={(e) => setOccFilters({ ...occFilters, shift: (e.target.value as SchoolShift) })}
                                                        >
                                                            <option value="">Selecione o turno</option>
                                                            {SCHOOL_SHIFTS_LIST.map(shift => (
                                                                <option key={shift} value={shift}>{SHIFT_LABELS[shift as SchoolShift] || shift}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </div>
                                                <Button
                                                    onClick={handleOccurrencesFetchStudents}
                                                    disabled={loading}
                                                    className="w-full py-4 text-base !bg-red-600 hover:!bg-red-700 shadow-lg text-white font-bold rounded-xl transition-all"
                                                >
                                                    {loading ? 'Buscando...' : '🔍 Buscar Alunos'}
                                                </Button>
                                            </div>
                                        )}

                                        {/* Step 2: Select Student */}
                                        {occStep === 'select_student' && (
                                            <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <button
                                                        onClick={() => setOccStep('filters')}
                                                        className="p-1.5 hover:bg-gray-100 rounded-full transition-colors text-gray-600"
                                                        title="Voltar aos Filtros"
                                                    >
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                                                        </svg>
                                                    </button>
                                                    <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">Escolha o Aluno ({occStudents.length})</h3>
                                                </div>
                                                <div className="mb-4 relative">
                                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                                    <input
                                                        type="text"
                                                        placeholder="Buscar por nome ou Código..."
                                                        className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none transition-all"
                                                        value={studentSearchTerm}
                                                        onChange={(e) => setStudentSearchTerm(e.target.value)}
                                                        autoFocus
                                                    />
                                                </div>
                                                <div className="grid grid-cols-1 gap-2 max-h-[400px] overflow-y-auto pr-2">
                                                    {occStudents.filter(s =>
                                                        s.name.toLowerCase().includes(studentSearchTerm.toLowerCase()) ||
                                                        (s.code && s.code.toLowerCase().includes(studentSearchTerm.toLowerCase()))
                                                    ).map(student => (
                                                        <button
                                                            key={student.id}
                                                            onClick={() => {
                                                                setSelectedOccStudent(student);
                                                                setOccStep('form');
                                                            }}
                                                            className="flex items-center justify-between p-4 rounded-xl border border-gray-100 hover:border-red-200 hover:bg-red-50 transition-all group text-left"
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 group-hover:bg-red-100 group-hover:text-red-500 transition-colors">
                                                                    <User className="w-5 h-5" />
                                                                </div>
                                                                <div>
                                                                    <p className="font-bold text-gray-900 leading-tight">{student.name}</p>
                                                                    <p className="text-[10px] text-gray-500 font-medium uppercase tracking-tighter mt-0.5">Código: {student.code}</p>
                                                                </div>
                                                            </div>
                                                            <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-red-500 transition-colors" />
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Step 3: Form */}
                                        {occStep === 'form' && selectedOccStudent && (
                                            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                                                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-red-600 shadow-sm">
                                                            <User className="w-5 h-5" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest leading-none mb-1">Aluno Selecionado</p>
                                                            <p className="font-bold text-gray-900">{selectedOccStudent.name}</p>
                                                        </div>
                                                    </div>
                                                    <button onClick={() => setOccStep('select_student')} className="text-xs text-red-600 font-bold hover:underline px-3 py-1 bg-white rounded-lg shadow-sm">Trocar</button>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Categoria</label>
                                                        <select
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500"
                                                            value={occData.category}
                                                            onChange={(e) => setOccData({ ...occData, category: (e.target.value as OccurrenceCategory) })}
                                                        >
                                                            {Object.entries(OccurrenceCategory).map(([key, value]) => (
                                                                <option key={key} value={value}>{value}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Data do Ocorrido</label>
                                                        <input
                                                            type="date"
                                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500"
                                                            value={occData.date}
                                                            onChange={(e) => setOccData({ ...occData, date: e.target.value })}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="space-y-2">
                                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex justify-between">
                                                        <span>Título da Ocorrência</span>
                                                        <span className="text-[10px] text-gray-400 capitalize">Modelos disponíveis abaixo</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        placeholder="Ex: Falta de material, Comportamento..."
                                                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-700 outline-none focus:ring-2 focus:ring-red-500 placeholder:text-gray-300"
                                                        value={occData.title}
                                                        onChange={(e) => setOccData({ ...occData, title: e.target.value })}
                                                    />

                                                    {/* Templates */}
                                                    <div className="flex flex-wrap gap-2 pt-1">
                                                        {(coordinator.segment ? OCCURRENCE_TEMPLATES[coordinator.segment] : []).map(template => (
                                                            <button
                                                                key={template}
                                                                onClick={() => setOccData({ ...occData, title: template })}
                                                                className="px-3 py-1.5 bg-white border border-gray-100 rounded-full text-[10px] font-bold text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all shadow-sm"
                                                            >
                                                                + {template}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div className="space-y-2">
                                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Descrição Detalhada</label>
                                                    <textarea
                                                        rows={4}
                                                        placeholder="Descreva o ocorrido com detalhes para registro no prontuário do aluno..."
                                                        className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl font-medium text-gray-700 outline-none focus:ring-2 focus:ring-red-500 placeholder:text-gray-300 resize-none"
                                                        value={occData.description}
                                                        onChange={(e) => setOccData({ ...occData, description: e.target.value })}
                                                    />
                                                </div>

                                                <Button
                                                    onClick={handleSaveOccurrence}
                                                    disabled={isSavingOcc}
                                                    className="w-full py-4 text-base !bg-green-600 hover:!bg-green-700 shadow-xl text-white font-black rounded-xl transition-all"
                                                >
                                                    {isSavingOcc ? 'Salvando...' : '💾 Confirmar e Registrar'}
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                // HISTORY VIEW
                                <div className="flex-1 overflow-hidden flex flex-col bg-gray-50 rounded-xl border border-gray-100">
                                    {/* Filter Bar */}
                                    <div className="p-4 bg-white border-b border-gray-100 flex gap-4 items-center">
                                        <div className="relative flex-1">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                            <input
                                                type="text"
                                                placeholder="Filtrar por aluno, turma, série..."
                                                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                                value={historyFilterTerm}
                                                onChange={(e) => setHistoryFilterTerm(e.target.value)}
                                            />
                                        </div>
                                        <select
                                            className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm"
                                            value={historyFilterMonth}
                                            onChange={(e) => setHistoryFilterMonth(e.target.value)}
                                        >
                                            <option value="">Todos os meses</option>
                                            <option value="1">Janeiro</option>
                                            <option value="2">Fevereiro</option>
                                            <option value="3">Março</option>
                                            <option value="4">Abril</option>
                                            <option value="5">Maio</option>
                                            <option value="6">Junho</option>
                                            <option value="7">Julho</option>
                                            <option value="8">Agosto</option>
                                            <option value="9">Setembro</option>
                                            <option value="10">Outubro</option>
                                            <option value="11">Novembro</option>
                                            <option value="12">Dezembro</option>
                                        </select>
                                        <select
                                            className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm"
                                            value={historyFilterCategory}
                                            onChange={(e) => setHistoryFilterCategory(e.target.value)}
                                        >
                                            <option value="">Todos os tipos</option>
                                            <option value={OccurrenceCategory.PEDAGOGICAL}>Pedagógica</option>
                                            <option value={OccurrenceCategory.DISCIPLINARY}>Disciplinar</option>
                                            <option value={OccurrenceCategory.POSITIVE}>Elogio/Positiva</option>
                                            <option value={OccurrenceCategory.HEALTH}>Saúde</option>
                                            <option value={OccurrenceCategory.OTHER}>Outra</option>
                                        </select>
                                    </div>
                                    <div className="px-4 pt-3 text-xs font-bold text-gray-500">
                                        {filteredHistory.length} {filteredHistory.length === 1 ? 'ocorrência encontrada' : 'ocorrências encontradas'}
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-4 pt-2 space-y-3">
                                        {historyLoading ? (
                                            <div className="text-center py-10 text-gray-400">Carregando histórico...</div>
                                        ) : filteredHistory.length === 0 ? (
                                            <div className="text-center py-10 text-gray-400">Nenhuma ocorrência encontrada.</div>
                                        ) : (
                                            filteredHistory.map(occ => (
                                                <div key={occ.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row justify-between gap-4 group hover:border-blue-200 transition-colors">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${occ.category === OccurrenceCategory.DISCIPLINARY ? 'bg-red-100 text-red-600' :
                                                                occ.category === OccurrenceCategory.POSITIVE ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'
                                                                }`}>
                                                                {occ.category}
                                                            </span>
                                                            <span className="text-[10px] text-gray-400 font-medium flex items-center gap-1">
                                                                <Clock className="w-3 h-3" />
                                                                {new Date(occ.timestamp).toLocaleDateString()}
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-gray-900 leading-tight mb-1">{occ.title}</h4>
                                                        <OccurrenceDescription
                                                            text={occ.description}
                                                            id={occ.id}
                                                            isExpanded={!!expandedOccurrences[occ.id]}
                                                            onToggle={() => setExpandedOccurrences(prev => ({ ...prev, [occ.id]: !prev[occ.id] }))}
                                                        />
                                                        <div className="mt-2 flex items-center gap-2 text-[10px] text-gray-400">
                                                            <span className="font-bold text-gray-500">{occ.studentName}</span> • <span>{occ.gradeLevel} - {occ.schoolClass}</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-row md:flex-col items-center justify-center gap-2 border-t md:border-t-0 md:border-l border-gray-100 pt-3 md:pt-0 md:pl-4">
                                                        <button
                                                            onClick={() => handleDeleteOccurrence(occ.id)}
                                                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                            title="Excluir Ocorrência"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}



                    {/* CALENDAR VIEW (activeTab === 'calendar') */}
                    {activeTab === 'calendar' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-0 md:p-6 mb-8 animate-fade-in-up flex flex-col h-full">
                            {/* Header */}
                            <div className="flex justify-end mb-4 px-4 md:px-0">
                                <button
                                    onClick={handlePrintCalendar}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 text-gray-500 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-gray-50 hover:text-blue-950 transition-all shadow-sm active:scale-95 cursor-pointer"
                                >
                                    <Printer className="w-3.5 h-3.5" />
                                    Imprimir
                                </button>
                            </div>

                            {/* Content */}
                            <div className="flex-1 overflow-y-auto p-0 md:p-4 bg-gray-50/20">
                                <div className="max-w-5xl mx-auto">
                                    <SchoolCalendar events={calendarEvents} />
                                </div>
                            </div>
                        </div>
                    )
                    }


                    {/* ATTENDANCE VIEW (activeTab === 'attendance') */}
                    {activeTab === 'attendance' && (
                        <div className="space-y-6 animate-fade-in-up md:p-6 p-4">
                            {/* Header */}
                            <div className="flex items-center gap-3 mb-2 print:hidden">
                                <div className="p-3 bg-blue-50 text-blue-950 rounded-xl shadow-sm">
                                    <Users className="w-6 h-6" />
                                </div>
                                <div>
                                    <h1 className="text-2xl font-bold text-gray-800">Controle de Frequência</h1>
                                    <p className="text-gray-500 text-sm">Gerencie a chamada diária e acompanhe relatórios de lançamentos.</p>
                                </div>
                            </div>

                            {/* Sub-tab Switcher */}
                            <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm max-w-xl print:hidden">
                                <button
                                    type="button"
                                    onClick={() => setAttendanceSubTab('record')}
                                    className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${attendanceSubTab === 'record' ? 'bg-blue-950 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}
                                >
                                    Realizar Chamada
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAttendanceSubTab('report')}
                                    className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${attendanceSubTab === 'report' ? 'bg-blue-950 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}
                                >
                                    Relatório de Chamadas
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAttendanceSubTab('licenses')}
                                    className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${attendanceSubTab === 'licenses' ? 'bg-blue-950 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}
                                >
                                    Gerenciar Licenças
                                </button>
                            </div>

                            {attendanceSubTab === 'record' && (
                                <>
                                    {/* FILTERS CARD */}
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 print:hidden">
                                        <div className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Data</label>
                                                <input
                                                    type="date"
                                                    value={attDate}
                                                    onChange={e => setAttDate(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg font-medium text-gray-700 focus:ring-2 focus:ring-blue-950 outline-none transition-all hover:bg-white focus:bg-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Série</label>
                                                <select
                                                    value={attGrade}
                                                    onChange={e => setAttGrade(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-950 transition-all hover:bg-white focus:bg-white"
                                                >
                                                    <option value="">Selecione...</option>
                                                    {availableGradesForAttendance.map(g => (
                                                        <option key={g.id} value={g.id}>{g.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="md:col-span-1">
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Turno</label>
                                                <select
                                                    value={attShift}
                                                    onChange={e => setAttShift(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-950 transition-all hover:bg-white focus:bg-white"
                                                >
                                                    <option value="">Selecione...</option>
                                                    {SCHOOL_SHIFTS_LIST.map(s => <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>)}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Turma</label>
                                                <select
                                                    value={attClass}
                                                    onChange={e => setAttClass(e.target.value as SchoolClass)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-950 transition-all hover:bg-white focus:bg-white"
                                                >
                                                    {SCHOOL_CLASSES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Disciplina</label>
                                                <select
                                                    value={attSubject}
                                                    onChange={e => setAttSubject(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-950 transition-all hover:bg-white focus:bg-white"
                                                >
                                                    <option value="">Selecione...</option>
                                                    {loadingAcademic ? (
                                                        <option>Carregando...</option>
                                                    ) : (
                                                        availableSubjectsForAttendance.map(s => (
                                                            <option key={s.id} value={s.id}>{SUBJECT_LABELS[s.id] || s.name}</option>
                                                        ))
                                                    )}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Bimestre</label>
                                                <select
                                                    value={attFilterBimester}
                                                    onChange={e => setAttFilterBimester(Number(e.target.value))}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-950 transition-all hover:bg-white focus:bg-white"
                                                >
                                                    <option value={1}>1º Bimestre</option>
                                                    <option value={2}>2º Bimestre</option>
                                                    <option value={3}>3º Bimestre</option>
                                                    <option value={4}>4º Bimestre</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div className="mt-4 flex justify-end">
                                            <Button
                                                onClick={handleLoadCoordinatorAttendance}
                                                disabled={attLoading}
                                                className="!bg-blue-950 hover:!bg-black text-white font-bold px-8 py-2.5 shadow-lg shadow-blue-100 rounded-xl transition-all active:scale-95"
                                            >
                                                {attLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Buscar Chamada'}
                                            </Button>
                                        </div>
                                    </div>

                                    {/* LOADING STATE */}
                                    {attLoading && (
                                        <div className="text-center py-12">
                                            <Loader2 className="w-10 h-10 animate-spin text-blue-950 mx-auto mb-4" />
                                            <p className="text-gray-500 animate-pulse font-medium">Carregando lista de alunos...</p>
                                        </div>
                                    )}

                                    {/* LISTA DE ALUNOS */}
                                    {!attLoading && attStudents.length > 0 && (
                                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4">
                                            <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col md:flex-row justify-between md:items-center gap-4">
                                                <div>
                                                    <h3 className="font-bold text-gray-800 text-lg">Lista de Presença</h3>
                                                    <p className="text-xs text-gray-500 font-medium mt-1">
                                                        {attStudents.length} alunos encontrados • {attDate.split('-').reverse().join('/')} • {SUBJECT_LABELS[attSubject] || attSubject}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-3 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-sm">
                                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Aulas no Dia:</label>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => setAttLessonCount(Math.max(1, attLessonCount - 1))}
                                                            className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-600"
                                                        >-</button>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="5"
                                                            value={attLessonCount}
                                                            onChange={e => setAttLessonCount(Number(e.target.value))}
                                                            className="w-10 text-center font-bold text-gray-800 outline-none"
                                                        />
                                                        <button
                                                            onClick={() => setAttLessonCount(Math.min(5, attLessonCount + 1))}
                                                            className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-600"
                                                        >+</button>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-sm text-left">
                                                    <thead className="bg-gray-50 text-gray-500 uppercase font-bold text-xs sticky top-0 z-10">
                                                        <tr>
                                                            <th className="px-6 py-4 border-b border-gray-100">Aluno</th>
                                                            <th className="px-6 py-4 text-center border-b border-gray-100 w-64">Status</th>
                                                            <th className="px-6 py-4 text-center border-b border-gray-100 w-32">Faltas Reg.</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-50">
                                                        {attStudents.map(student => {
                                                            const status = attStatuses[student.id] ?? AttendanceStatus.PRESENT;
                                                            const absenceCount = attAbsenceOverrides[student.id] !== undefined
                                                                ? attAbsenceOverrides[student.id]
                                                                : (status === AttendanceStatus.ABSENT ? attLessonCount : 0);

                                                            return (
                                                                <tr key={student.id} className={`hover:bg-blue-50/30 transition-colors ${status === AttendanceStatus.ABSENT ? 'bg-red-50/30' : ''}`}>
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
                                                                                    <span className={`text-[10px] font-bold ${status === AttendanceStatus.ABSENT ? 'text-red-600' : 'text-gray-500'}`}>{student.name.substring(0, 2).toUpperCase()}</span>
                                                                                )}
                                                                            </button>
                                                                            <div>
                                                                                <div className="flex items-center gap-2">
                                                                                    <p className={`font-bold ${status === AttendanceStatus.ABSENT ? 'text-red-900' : 'text-gray-900'}`}>{student.name}</p>
                                                                                    <span className="text-[10px] text-gray-400 font-medium">COD: {student.code}</span>
                                                                                </div>
                                                                                {/* Visualização de faltas (estilo Professor) */}
                                                                                {(() => {
                                                                                    const absences = attAbsenceData[student.id] || {
                                                                                        bimester: { 1: { count: 0, details: {} }, 2: { count: 0, details: {} }, 3: { count: 0, details: {} }, 4: { count: 0, details: {} } },
                                                                                        year: 0
                                                                                    };
                                                                                    const bimesterBreakdown = absences.bimester;
                                                                                    return (
                                                                                        <div className="text-[11px] text-gray-500 mt-1 font-normal flex items-center gap-x-3 gap-y-1 flex-wrap">
                                                                                            <div className="flex gap-2 text-[11px] border-r pr-3 border-gray-300 items-start">
                                                                                                <div className="flex flex-col">
                                                                                                    <span>
                                                                                                        {attFilterBimester}º Bimestre: <strong className="text-red-600 font-bold">{bimesterBreakdown[attFilterBimester]?.count || 0} falta(s)</strong>
                                                                                                    </span>
                                                                                                    {bimesterBreakdown[attFilterBimester]?.count > 0 && (
                                                                                                        <div className="mt-0.5 flex flex-wrap gap-1">
                                                                                                            {Object.entries(bimesterBreakdown[attFilterBimester].details).map(([month, days]) => (
                                                                                                                <span key={month} className="text-[10px] text-gray-500">
                                                                                                                    <strong className="text-gray-700">{month}:</strong> {(days as any).map((d: any) => `[${d.day}${d.count > 1 ? ` (${d.count})` : ''}]`).join(' ')} <span className="text-gray-300">|</span>
                                                                                                                </span>
                                                                                                            ))}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </div>
                                                                                            </div>
                                                                                            <span>Total no Ano: <strong className="text-gray-700 font-bold">{absences.year} falta(s)</strong></span>
                                                                                        </div>
                                                                                    );
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-4 text-center">
                                                                        <div className="flex flex-col items-center">
                                                                            <div className="flex justify-center bg-gray-100 p-1 rounded-lg inline-flex">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setAttStatuses(prev => ({ ...prev, [student.id]: AttendanceStatus.PRESENT }));
                                                                                        setAttAbsenceOverrides(prev => {
                                                                                            const copy = { ...prev };
                                                                                            delete copy[student.id]; // Remove override on Present
                                                                                            return copy;
                                                                                        });
                                                                                        setAttExcusedStatuses(prev => {
                                                                                            const copy = { ...prev };
                                                                                            delete copy[student.id];
                                                                                            return copy;
                                                                                        });
                                                                                        setAttExcusedReasons(prev => {
                                                                                            const copy = { ...prev };
                                                                                            delete copy[student.id];
                                                                                            return copy;
                                                                                        });
                                                                                    }}
                                                                                    className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all shadow-sm ${status === AttendanceStatus.PRESENT ? 'bg-white text-green-700 shadow ring-1 ring-black/5' : 'text-gray-400 hover:text-gray-600'}`}
                                                                                >
                                                                                    Presente
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setAttStatuses(prev => ({ ...prev, [student.id]: AttendanceStatus.ABSENT }));
                                                                                    }}
                                                                                    className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all shadow-sm ${status === AttendanceStatus.ABSENT ? 'bg-white text-red-700 shadow ring-1 ring-black/5' : 'text-gray-400 hover:text-gray-600'}`}
                                                                                >
                                                                                    Faltou
                                                                                </button>
                                                                            </div>

                                                                            {status === AttendanceStatus.ABSENT && (
                                                                                <div className="mt-2 flex flex-col items-center gap-1.5 animate-fade-in-up">
                                                                                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold text-gray-600">
                                                                                        <input
                                                                                            type="checkbox"
                                                                                            checked={!!attExcusedStatuses[student.id]}
                                                                                            onChange={(e) => {
                                                                                                const checked = e.target.checked;
                                                                                                setAttExcusedStatuses(prev => ({ ...prev, [student.id]: checked }));
                                                                                                if (!checked) {
                                                                                                    setAttExcusedReasons(prev => {
                                                                                                        const copy = { ...prev };
                                                                                                        delete copy[student.id];
                                                                                                        return copy;
                                                                                                    });
                                                                                                } else {
                                                                                                    setAttExcusedReasons(prev => ({ ...prev, [student.id]: 'Atestado Médico' }));
                                                                                                }
                                                                                            }}
                                                                                            className="rounded border-gray-300 text-blue-900 focus:ring-blue-900"
                                                                                        />
                                                                                        Abonar Falta
                                                                                    </label>
                                                                                    {attExcusedStatuses[student.id] && (
                                                                                        <select
                                                                                            value={attExcusedReasons[student.id] || 'Atestado Médico'}
                                                                                            onChange={(e) => {
                                                                                                setAttExcusedReasons(prev => ({ ...prev, [student.id]: e.target.value }));
                                                                                            }}
                                                                                            className="mt-1 text-[10px] font-bold p-1 bg-white border border-gray-200 rounded outline-none text-gray-700"
                                                                                        >
                                                                                            <option value="Atestado Médico">Atestado Médico</option>
                                                                                            <option value="Acompanhamento Médico / Consulta">Acompanhamento Médico / Consulta</option>
                                                                                            <option value="Representação Escolar / Olimpíada / Esporte">Representação Escolar / Olimpíada / Esporte</option>
                                                                                            <option value="Motivos Familiares / Luto">Motivos Familiares / Luto</option>
                                                                                            <option value="Casos Fortuitos (Chuva / Trânsito / Força Maior)">Casos Fortuitos (Chuva / Trânsito / Força Maior)</option>
                                                                                            <option value="Outros">Outros</option>
                                                                                        </select>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-4 text-center">
                                                                        <div className={`transition-opacity duration-200 ${status === AttendanceStatus.ABSENT ? 'opacity-100' : 'opacity-20 grayscale pointer-events-none'}`}>
                                                                            <input
                                                                                type="number"
                                                                                min="1"
                                                                                max="10"
                                                                                value={absenceCount}
                                                                                onChange={(e) => {
                                                                                    const val = parseInt(e.target.value) || 1;
                                                                                    setAttAbsenceOverrides(prev => ({ ...prev, [student.id]: val }));
                                                                                }}
                                                                                className="w-16 p-2 text-center border border-gray-200 rounded-lg focus:border-blue-950 focus:ring-2 focus:ring-blue-100 outline-none font-bold text-gray-700 shadow-sm"
                                                                            />
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                            <div className="p-4 bg-gray-50 border-t border-gray-200 flex justify-end">
                                                <Button
                                                    onClick={handleSaveCoordinatorAttendance}
                                                    disabled={attSaving}
                                                    className="!bg-green-600 hover:!bg-green-700 text-white font-bold px-8 py-3 shadow-lg shadow-green-200 flex items-center gap-2 rounded-xl transition-all hover:-translate-y-0.5"
                                                >
                                                    {attSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Save className="w-5 h-5" /> Salvar Frequência</>}
                                                </Button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Messages if no students found after search */}
                                    {!attLoading && attStudents.length === 0 && attSubject && (
                                        <div className="text-center py-20">
                                            <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-gray-100">
                                                <ClipboardList className="w-10 h-10 text-gray-300" />
                                            </div>
                                            <h3 className="text-gray-900 font-bold text-lg mb-1">Nenhum aluno encontrado</h3>
                                            <p className="text-gray-500 max-w-sm mx-auto">Verifique os filtros de Data, Série, Turno e Turma selecionados acima.</p>
                                        </div>
                                    )}
                                </>
                            )}

                            {attendanceSubTab === 'report' && (
                                <div className="space-y-6">
                                    {/* Print-only Header */}
                                    <div className="hidden print:block text-center border-b pb-4 mb-6">
                                        <h2 className="text-xl font-bold uppercase tracking-wide text-gray-800">Relatório de Chamadas Realizadas</h2>
                                        <p className="text-sm font-medium text-gray-500 mt-1">
                                            Unidade: {UNIT_LABELS[currentUnit as SchoolUnit] || currentUnit} • Período: {
                                                reportType === 'daily'
                                                    ? `Data: ${reportDailyDate.split('-').reverse().join('/')}`
                                                    : reportType === 'bimester'
                                                        ? `${reportBimester}º Bimestre / ${reportYear}`
                                                        : `${['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][reportMonth - 1]} / ${reportYear}`
                                            }
                                        </p>
                                    </div>

                                    {/* Filters Card */}
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 print:hidden">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row gap-4 lg:items-end">
                                            <div className="w-full lg:flex-1 lg:min-w-[120px]">
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Período</label>
                                                <select
                                                    value={reportType}
                                                    onChange={e => setReportType(e.target.value as any)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    <option value="monthly">Mensal</option>
                                                    <option value="bimester">Bimestral</option>
                                                    <option value="daily">Diário</option>
                                                </select>
                                            </div>

                                            {reportType === 'monthly' && (
                                                <div className="w-full lg:flex-1 lg:min-w-[120px]">
                                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Mês</label>
                                                    <select
                                                        value={reportMonth}
                                                        onChange={e => setReportMonth(Number(e.target.value))}
                                                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                    >
                                                        {['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'].map((m, idx) => (
                                                            <option key={idx} value={idx + 1}>{m}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            {reportType === 'bimester' && (
                                                <div className="w-full lg:flex-1 lg:min-w-[120px]">
                                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Bimestre</label>
                                                    <select
                                                        value={reportBimester}
                                                        onChange={e => setReportBimester(Number(e.target.value))}
                                                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                    >
                                                        <option value={1}>1º Bimestre</option>
                                                        <option value={2}>2º Bimestre</option>
                                                        <option value={3}>3º Bimestre</option>
                                                        <option value={4}>4º Bimestre</option>
                                                    </select>
                                                </div>
                                            )}

                                            {reportType === 'daily' && (
                                                <div className="w-full lg:flex-1 lg:min-w-[150px]">
                                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Data</label>
                                                    <input
                                                        type="date"
                                                        value={reportDailyDate}
                                                        onChange={e => setReportDailyDate(e.target.value)}
                                                        className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                    />
                                                </div>
                                            )}

                                            {reportType !== 'daily' && (
                                                <div className="w-full lg:flex-1 lg:min-w-[100px]">
                                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Ano</label>
                                                    <select
                                                        value={reportYear}
                                                        onChange={e => setReportYear(Number(e.target.value))}
                                                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                    >
                                                        {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => (
                                                            <option key={y} value={y}>{y}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            <div className="w-full sm:col-span-2 lg:flex-[2] lg:min-w-[200px] relative">
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Buscar Professor</label>
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        placeholder="Digite o nome do professor..."
                                                        value={reportSearch}
                                                        onChange={e => setReportSearch(e.target.value)}
                                                        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-950 outline-none"
                                                    />
                                                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                                </div>
                                            </div>

                                            <div className="w-full sm:col-span-2 lg:w-auto">
                                                <button
                                                    type="button"
                                                    onClick={handleCalculateAttendanceReport}
                                                    disabled={loadingReport}
                                                    className="w-full px-8 py-2.5 bg-blue-950 hover:bg-black text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 shadow flex items-center justify-center gap-1.5"
                                                >
                                                    {loadingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
                                                    Gerar Relatório
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Loading state */}
                                    {loadingReport && (
                                        <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                                            <Loader2 className="w-10 h-10 animate-spin text-blue-950 mx-auto mb-4" />
                                            <p className="text-gray-500 font-bold uppercase text-xs tracking-widest animate-pulse">Processando dados de lançamentos...</p>
                                        </div>
                                    )}

                                    {/* Report Data view */}
                                    {!loadingReport && attendanceReportData.length === 0 && (
                                        <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                                            <ClipboardList className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                                            <h3 className="text-gray-800 font-bold text-lg">Nenhum dado gerado</h3>
                                            <p className="text-gray-400 text-sm mt-1">Preencha os filtros e clique em "Gerar" para processar o relatório de chamadas.</p>
                                        </div>
                                    )}

                                    {!loadingReport && attendanceReportData.length > 0 && (
                                        <CoordinatorAttendanceReport
                                            reportData={attendanceReportData}
                                            month={reportMonth}
                                            year={reportYear}
                                            unit={currentUnit}
                                            loading={loadingReport}
                                            searchTerm={reportSearch}
                                            reportType={reportType}
                                            bimester={reportBimester}
                                            dailyDate={reportDailyDate}
                                        />
                                    )}
                                </div>
                            )}

                            {attendanceSubTab === 'licenses' && (
                                <div className="space-y-6">
                                    {/* FILTERS CARD - Layout 2 colunas (padrão Nova Ocorrência) */}
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 print:hidden">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            {/* Nível de Ensino */}
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Nível de Ensino</label>
                                                <select
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none appearance-none cursor-pointer hover:border-blue-950 transition-colors"
                                                    value={licenseFilters.level}
                                                    onChange={(e) => setLicenseFilters({ ...licenseFilters, level: e.target.value, grade: '' })}
                                                >
                                                    <option value="">Selecione o nível</option>
                                                    {filteredSegments.map(s => (
                                                        <option key={s.id} value={s.id}>{s.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            {/* Série/Ano */}
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Série/Ano</label>
                                                <select
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none appearance-none cursor-pointer hover:border-blue-950 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                                    value={licenseFilters.grade}
                                                    disabled={!licenseFilters.level}
                                                    onChange={(e) => setLicenseFilters({ ...licenseFilters, grade: e.target.value })}
                                                >
                                                    <option value="">Selecione a série</option>
                                                    {licenseFilters.level && academicGrades.filter(g => {
                                                        return g.segmentId === licenseFilters.level && g.isActive;
                                                    }).map(grade => (
                                                        <option key={grade.id} value={grade.id}>{grade.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            {/* Turma */}
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Turma</label>
                                                <select
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none appearance-none cursor-pointer hover:border-blue-950 transition-colors"
                                                    value={licenseFilters.class}
                                                    onChange={(e) => setLicenseFilters({ ...licenseFilters, class: e.target.value })}
                                                >
                                                    <option value="">Selecione a turma</option>
                                                    {SCHOOL_CLASSES_OPTIONS.map(opt => (
                                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            {/* Turno */}
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Turno</label>
                                                <select
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none appearance-none cursor-pointer hover:border-blue-950 transition-colors"
                                                    value={licenseFilters.shift}
                                                    onChange={(e) => setLicenseFilters({ ...licenseFilters, shift: e.target.value })}
                                                >
                                                    <option value="">Selecione o turno</option>
                                                    {SCHOOL_SHIFTS_LIST.map(shift => (
                                                        <option key={shift} value={shift}>{SHIFT_LABELS[shift as SchoolShift] || shift}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                        {/* Botão Buscar - largura total */}
                                        <div className="mt-5">
                                            <button
                                                type="button"
                                                onClick={handleLicensesFetchStudents}
                                                disabled={licenseLoading}
                                                className="w-full flex items-center justify-center gap-2 px-8 py-3.5 bg-blue-950 hover:bg-black text-white font-bold rounded-xl transition-all active:scale-[0.99] shadow-sm disabled:opacity-50 text-sm uppercase tracking-wider"
                                            >
                                                {licenseLoading
                                                    ? <><svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg> Buscando...</>
                                                    : <>🔍 Buscar Alunos</>
                                                }
                                            </button>
                                        </div>

                                    </div>

                                    {/* LOADING STATE */}
                                    {licenseLoading && (
                                        <div className="text-center py-12">
                                            <svg className="w-10 h-10 animate-spin text-blue-950 mx-auto mb-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                                            <p className="text-gray-500 font-medium">Carregando lista de alunos...</p>
                                        </div>
                                    )}

                                    {/* LISTA DE ALUNOS */}
                                    {!licenseLoading && licenseStudents.length > 0 && (
                                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                            <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col md:flex-row justify-between md:items-center gap-4">
                                                <div>
                                                    <h3 className="font-bold text-gray-800 text-lg">Alunos Encontrados</h3>
                                                    <p className="text-xs text-gray-500 font-medium mt-1">
                                                        {licenseStudents.filter(s =>
                                                            s.name.toLowerCase().includes(licenseStudentSearchTerm.toLowerCase()) ||
                                                            (s.code && s.code.toLowerCase().includes(licenseStudentSearchTerm.toLowerCase()))
                                                        ).length} de {licenseStudents.length} alunos exibidos
                                                    </p>
                                                </div>
                                                <div className="w-full md:max-w-xs relative">
                                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                                    <input
                                                        type="text"
                                                        placeholder="Buscar por nome ou código..."
                                                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all"
                                                        value={licenseStudentSearchTerm}
                                                        onChange={(e) => setLicenseStudentSearchTerm(e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto">
                                                {licenseStudents.filter(s =>
                                                    s.name.toLowerCase().includes(licenseStudentSearchTerm.toLowerCase()) ||
                                                    (s.code && s.code.toLowerCase().includes(licenseStudentSearchTerm.toLowerCase()))
                                                ).map(student => (
                                                    <div
                                                        key={student.id}
                                                        className="flex items-center justify-between p-4 rounded-xl border border-gray-100 hover:border-orange-200 hover:bg-orange-50/20 transition-all"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            {/* Foto 3x4 do aluno */}
                                                            <button
                                                                type="button"
                                                                onClick={() => student.photoUrl && setLicensePhotoModal({ isOpen: true, url: student.photoUrl, name: student.name })}
                                                                className={`w-10 h-[53px] rounded-lg overflow-hidden border-2 border-orange-200 bg-orange-50 flex items-center justify-center flex-shrink-0 shadow-sm ${student.photoUrl ? 'hover:scale-105 transition-transform cursor-pointer' : 'cursor-default'}`}
                                                                title={student.photoUrl ? 'Ampliar foto' : student.name}
                                                            >
                                                                {student.photoUrl ? (
                                                                    <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    <span className="text-orange-600 font-black text-xs">{student.name.substring(0, 2).toUpperCase()}</span>
                                                                )}
                                                            </button>
                                                            <div>
                                                                <p className="font-bold text-gray-900 text-sm">{student.name}</p>
                                                                <p className="text-[10px] text-gray-400 font-medium">COD: {student.code || '—'}</p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedReportStudent(student);
                                                                setOnlyLicenseModal(true);
                                                                setInitialShowLicenseModal(true);
                                                                setReportModalOpen(true);
                                                            }}
                                                            className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-lg text-xs transition-all active:scale-95 flex items-center gap-1 shadow-sm flex-shrink-0 ml-2"
                                                        >
                                                            <CalendarIcon className="w-3.5 h-3.5" />
                                                            Gerenciar
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* ESTADO VAZIO */}
                                    {!licenseLoading && licenseStudents.length === 0 && licenseFilters.level && (
                                        <div className="text-center py-20 bg-white rounded-2xl border border-gray-200">
                                            <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-gray-100">
                                                <ClipboardList className="w-10 h-10 text-gray-300" />
                                            </div>
                                            <h3 className="text-gray-900 font-bold text-lg mb-1">Nenhum aluno encontrado</h3>
                                            <p className="text-gray-500 max-w-sm mx-auto text-sm">Verifique os filtros selecionados e tente buscar novamente.</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'crm' && (
                        <div className="space-y-6 animate-fade-in-up md:p-6 p-4">
                            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-3 bg-blue-50 text-blue-950 rounded-xl shadow-sm border border-blue-100">
                                        <HeartHandshake className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-bold text-gray-800">Atendimentos</h2>
                                        <p className="text-gray-500 text-sm">CRM Pedagógico e Registro de Reuniões</p>
                                    </div>
                                </div>
                                <Button
                                    onClick={() => { resetCrmForm(); setIsCrmModalOpen(true); }}
                                    className="!bg-blue-950 hover:!bg-black text-white font-bold px-6 py-2.5 rounded-xl shadow-lg flex items-center gap-2"
                                >
                                    <Plus className="w-5 h-5" /> Novo Atendimento
                                </Button>
                            </div>

                            {/* FILTERS */}
                            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row gap-4 items-center">
                                <div className="relative flex-1 w-full">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Buscar por aluno ou pauta..."
                                        value={crmSearch}
                                        onChange={(e) => setCrmSearch(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all"
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <Filter className="w-4 h-4 text-gray-400" />
                                    <select
                                        value={crmStatusFilter}
                                        onChange={(e) => setCrmStatusFilter(e.target.value as any)}
                                        className="bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold px-3 py-2 outline-none focus:ring-2 focus:ring-blue-950"
                                    >
                                        <option value="all">Todos Status</option>
                                        <option value="Pendente">Pendentes</option>
                                        <option value="Concluído">Concluídos</option>
                                    </select>
                                </div>
                            </div>

                            {/* LIST */}
                            {crmLoading ? (
                                <div className="py-20 text-center">
                                    <Loader2 className="w-10 h-10 animate-spin text-blue-950 mx-auto mb-4" />
                                    <p className="text-gray-500 font-medium">Carregando atendimentos...</p>
                                </div>
                            ) : filteredCrmAttendances.length === 0 ? (
                                <div className="py-20 text-center bg-white rounded-3xl border border-dashed border-gray-300">
                                    <HeartHandshake className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                                    <h3 className="text-gray-900 font-bold text-lg">Nenhum registro encontrado</h3>
                                    <p className="text-gray-500">Comece registrando um novo atendimento pedagógico.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {filteredCrmAttendances.map(a => (
                                        <div key={a.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:border-blue-200 transition-all shadow-sm hover:shadow-md">
                                            <div className="p-5">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-bold text-xs border border-blue-100">
                                                            {a.studentName.substring(0, 2).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <h4 className="font-bold text-gray-900">{a.studentName}</h4>
                                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                                                                {a.gradeLevel} • Turma {a.schoolClass} • {SHIFT_LABELS[a.shift as SchoolShift] || a.shift}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); toggleCrmStatus(a); }}
                                                            className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all ${a.status === 'Concluído' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}
                                                        >
                                                            {a.status}
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteCrmAttendance(a.id)}
                                                            className="p-1.5 text-gray-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                            title="Excluir Registro"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="space-y-3 md:pl-13 pl-0">
                                                    <div className="flex items-start gap-2">
                                                        <ClipboardList className="w-4 h-4 text-blue-950 mt-0.5 shrink-0" />
                                                        <p className="text-sm text-gray-700 font-medium"><span className="text-gray-400 font-bold mr-2">PAUTA:</span> {a.topic}</p>
                                                    </div>
                                                    {a.agreements && (
                                                        <div className="flex items-start gap-2 bg-gray-50 p-3 rounded-xl border border-gray-100">
                                                            <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                                                            <p className="text-sm text-gray-700 italic"><span className="text-gray-400 font-bold not-italic mr-2">COMBINADOS:</span> {a.agreements}</p>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex flex-col md:flex-row justify-between items-center gap-3">
                                                <div className="flex items-center gap-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                                                    <span className="flex items-center gap-1"><CalendarIcon className="w-3.5 h-3.5" /> {safeParseDate(a.date).toLocaleDateString()}</span>
                                                    {a.followUpDate && (
                                                        <span className="flex items-center gap-1 text-orange-600 font-black"><Clock className="w-3.5 h-3.5" /> RETORNO: {safeParseDate(a.followUpDate).toLocaleDateString()}</span>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-gray-400 font-medium italic">
                                                    Registrado por: {(() => {
                                                        const contact = unitContacts.find(c => c.id === a.authorId);
                                                        return contact ? `${getCoordinatorTitle(contact.gender, contact.role, contact.unit)} ${contact.name}` : a.authorName;
                                                    })()}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* MESSAGES VIEW (activeTab === 'messages') */}
                    {activeTab === 'messages' && (
                        <div className="space-y-6 animate-fade-in-up">
                            {/* Messages Filter & Stats */}
                            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-2">
                                <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
                                    {['all', 'new', 'read'].map((filter) => (
                                        <button
                                            key={filter}
                                            onClick={() => setMessageFilter(filter as any)}
                                            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${messageFilter === filter ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'text-gray-500 hover:bg-gray-50'}`}
                                        >
                                            {filter === 'all' ? 'Todas' : filter === 'new' ? `Novas (${messages.filter(m => m.status === 'new').length})` : 'Lidas/Respondidas'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {filteredMessages.length === 0 ? (
                                <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-gray-200 mt-6 animate-fade-in-up">
                                    <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                                        <CheckCircle2 className="w-8 h-8 text-green-600" />
                                    </div>
                                    <h3 className="text-lg font-medium text-gray-900">Tudo em dia!</h3>
                                    <p className="mt-1 text-sm text-gray-500">
                                        {pendingGradesStudents.length === 0 && !quickClassFilter && !quickGradeFilter && !quickShiftFilter && !quickSubjectFilter && !quickBimesterFilter
                                            ? "Não há notas, médias ou recuperações pendentes no momento."
                                            : "Nenhuma pendência encontrada para os filtros selecionados."}
                                    </p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-6">
                                    {filteredMessages.map((msg) => (
                                        <div key={msg.id} className={`bg-white rounded-2xl shadow-sm border overflow-hidden transition-all duration-300 ${msg.status === 'new' ? 'border-blue-200 ring-4 ring-blue-50/50' : 'border-gray-200'}`}>
                                            <div className="p-6">
                                                {/* Header: Student Info & Metadata */}
                                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 pb-4 border-b border-gray-50">
                                                    <div className="flex items-center gap-4">
                                                        <div className="w-12 h-16 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 border border-slate-200 shadow-sm overflow-hidden shrink-0">
                                                            {studentProfiles[msg.studentId]?.photoUrl ? (
                                                                <img src={studentProfiles[msg.studentId].photoUrl} alt={msg.studentName} className="w-full h-full object-cover" />
                                                            ) : (
                                                                <User className="w-6 h-6" />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <h4 className="font-black text-gray-900 text-lg leading-tight">{msg.studentName}</h4>

                                                            {/* Student Details */}
                                                            {studentProfiles[msg.studentId] && (
                                                                <div className="flex flex-wrap gap-2 mt-1 mb-1">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                                                        {studentProfiles[msg.studentId].gradeLevel}
                                                                    </span>
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                                                        Turma {studentProfiles[msg.studentId].schoolClass}
                                                                    </span>
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                                                        {SHIFT_LABELS[studentProfiles[msg.studentId].shift] || studentProfiles[msg.studentId].shift}
                                                                    </span>
                                                                </div>
                                                            )}

                                                            <div className="flex items-center gap-2 mt-1">
                                                                <span className="text-[10px] text-blue-600 font-bold tracking-wider uppercase">{UNIT_LABELS[msg.unit as SchoolUnit] || msg.unit}</span>
                                                                <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                                                                <span className="text-[10px] text-gray-400 font-bold flex items-center gap-1 uppercase">
                                                                    <Clock className="w-3 h-3" />
                                                                    {new Date(msg.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-[10px] font-black uppercase px-3 py-1 rounded-full border shadow-sm ${msg.messageType === 'Elogio' ? 'bg-green-50 text-green-600 border-green-100' :
    msg.messageType === 'Sugestão' ? 'bg-blue-50 text-blue-600 border-blue-100' :
        msg.messageType === 'Reclamação' ? 'bg-red-50 text-red-600 border-red-100' :
            'bg-slate-50 text-slate-600 border-slate-100'
    }`}>
                                                            {msg.messageType}
                                                        </span>
                                                        {msg.status === 'read' && (
                                                            <span className="text-[10px] font-black uppercase px-3 py-1 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                                                                Lida
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Body: Message Content */}
                                                <div className="space-y-4">
                                                    <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 relative group">
                                                        <div className="absolute -top-3 left-4 bg-white px-2 py-0.5 rounded text-[10px] font-bold text-slate-400 border border-slate-100 shadow-sm">
                                                            MENSAGEM DO ALUNO
                                                        </div>
                                                        <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap pt-8">
                                                            {msg.content && msg.content.includes(']') ? msg.content.substring(msg.content.indexOf(']') + 1).trim() : (msg.content || '(Sem conteúdo)')}
                                                        </p>
                                                    </div>

                                                    {/* Existing Response */}
                                                    {msg.response && (
                                                        <div className="bg-blue-50/30 p-5 rounded-2xl border border-blue-100/50 relative">
                                                            <div className="absolute -top-3 left-4 bg-white px-2 py-0.5 rounded text-[10px] font-bold text-blue-400 border border-blue-100 shadow-sm flex items-center gap-1">
                                                                <Reply className="w-3 h-3" />
                                                                SUA RESPOSTA
                                                            </div>
                                                            <p className="text-slate-700 text-sm font-medium leading-relaxed italic pt-6">
                                                                "{msg.response}"
                                                            </p>
                                                            <div className="mt-3 text-[9px] text-blue-300 font-bold uppercase tracking-widest text-right">
                                                                Respondido em {new Date(msg.responseTimestamp!).toLocaleString('pt-BR')}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Reply Input Form */}
                                                    {replyingTo === msg.id && (
                                                        <div className="mt-6 space-y-4 animate-in slide-in-from-top-4 duration-300">
                                                            <div className="relative">
                                                                <textarea
                                                                    value={replyText}
                                                                    onChange={e => setReplyText(e.target.value)}
                                                                    placeholder="Escreva sua resposta atenciosa para o aluno..."
                                                                    className="w-full p-5 bg-white border-2 border-blue-100 rounded-2xl outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 text-sm min-h-[120px] shadow-sm transition-all"
                                                                    autoFocus
                                                                />
                                                                <div className="absolute bottom-4 right-4 text-[10px] font-bold text-slate-300 pointer-events-none">
                                                                    Pressione Enviar para responder
                                                                </div>
                                                            </div>
                                                            <div className="flex justify-end items-center gap-3">
                                                                <button
                                                                    onClick={() => setReplyingTo(null)}
                                                                    className="px-6 py-2.5 text-xs font-bold text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl transition-all"
                                                                >
                                                                    Cancelar
                                                                </button>
                                                                <Button
                                                                    onClick={() => handleSendReply(msg)}
                                                                    disabled={isSendingReply || !replyText.trim()}
                                                                    className="px-8 !py-2.5 !bg-blue-600 hover:!bg-blue-700 text-white shadow-lg shadow-blue-200 flex items-center gap-2"
                                                                >
                                                                    {isSendingReply ? 'Enviando...' : 'Enviar Resposta'}
                                                                    <Reply className="w-4 h-4" />
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Footer: Quick Actions */}
                                                {!replyingTo && (
                                                    <div className="mt-8 pt-6 border-t border-gray-50 flex flex-wrap justify-end gap-3">
                                                        {msg.status === 'new' && (
                                                            <button
                                                                onClick={() => handleMarkAsRead(msg.id)}
                                                                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
                                                            >
                                                                <CheckCircle2 className="w-4 h-4" />
                                                                Marcar como Lida
                                                            </button>
                                                        )}
                                                        {!msg.response && (
                                                            <Button
                                                                onClick={() => {
                                                                    setReplyingTo(msg.id);
                                                                    setReplyText('');
                                                                }}
                                                                className="px-8 !py-2.5 !bg-blue-950 hover:!bg-black text-white rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-gray-200"
                                                            >
                                                                <Reply className="w-4 h-4" />
                                                                Responder Aluno
                                                            </Button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* AGENDA REPORT VIEW */}
                    {activeTab === 'announcements' && (
                        <CoordinatorAnnouncementsView 
                            coordinator={coordinator} 
                            announcements={announcements}
                            unitContacts={unitContacts}
                            onCreateNotification={onCreateNotification}
                        />
                    )}

                    {activeTab === 'agenda_report' && (
                        <CoordinatorAgendaReport unit={currentUnit as SchoolUnit} coordinator={coordinator} />
                    )}

                    {/* PHOTOGRAPHER DEMANDS VIEW */}
                    {activeTab === 'photographer_demands' && (
                        <CoordinatorPhotographerDemands unit={currentUnit as SchoolUnit} coordinator={coordinator} />
                    )}
                    {isCrmModalOpen && (
                        <div className="fixed inset-0 bg-blue-950/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
                            <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                                {/* Header */}
                                <div className="p-6 bg-white border-b border-gray-100 flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                                            <HeartHandshake className="w-6 h-6 text-blue-950" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-gray-900 text-lg">Registro de Atendimento</h3>
                                            <p className="text-gray-500 text-xs text-medium">Preencha os detalhes do encontro</p>
                                        </div>
                                    </div>
                                    <button onClick={() => setIsCrmModalOpen(false)} className="p-2 hover:bg-gray-100 text-gray-400 rounded-full transition-colors">
                                        <X className="w-6 h-6" />
                                    </button>
                                </div>

                                <div className="flex-1 overflow-y-auto p-8 space-y-6">
                                    {/* Student Search */}
                                    <div className="space-y-2 relative">
                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Aluno</label>
                                        {!crmSelectedStudent ? (
                                            <div className="relative">
                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                                <input
                                                    type="text"
                                                    placeholder="Digite o nome ou Código do aluno..."
                                                    value={crmStudentSearch}
                                                    onChange={(e) => handleSearchStudentsForCrm(e.target.value)}
                                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all"
                                                />
                                                {crmMatchingStudents.length > 0 && (
                                                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden ring-1 ring-black ring-opacity-5">
                                                        {crmMatchingStudents.map(student => (
                                                            <button
                                                                key={student.id}
                                                                onClick={() => {
                                                                    setCrmSelectedStudent(student);
                                                                    setCrmMatchingStudents([]);
                                                                }}
                                                                className="w-full p-3 flex items-center justify-between hover:bg-blue-50 transition-colors text-left border-b border-gray-50 last:border-0"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-800 text-sm">{student.name}</p>
                                                                    <p className="text-[10px] text-gray-400">{student.gradeLevel} • {student.schoolClass}</p>
                                                                </div>
                                                                <Plus className="w-4 h-4 text-blue-950" />
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-100 rounded-xl">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-blue-950 text-white flex items-center justify-center font-bold text-xs">
                                                        {crmSelectedStudent.name.substring(0, 2).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-blue-950 text-sm">{crmSelectedStudent.name}</p>
                                                        <p className="text-[10px] text-blue-600 font-bold uppercase">{crmSelectedStudent.gradeLevel} • {crmSelectedStudent.schoolClass}</p>
                                                    </div>
                                                </div>
                                                <button onClick={() => setCrmSelectedStudent(null)} className="text-blue-950 hover:bg-blue-100 p-1.5 rounded-full transition-colors">
                                                    <Edit className="w-4 h-4" />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Data do Atendimento</label>
                                            <input
                                                type="date"
                                                value={crmForm.date}
                                                onChange={(e) => setCrmForm({ ...crmForm, date: e.target.value })}
                                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-bold text-gray-700"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Data de Retorno (Opcional)</label>
                                            <input
                                                type="date"
                                                value={crmForm.followUpDate}
                                                onChange={(e) => setCrmForm({ ...crmForm, followUpDate: e.target.value })}
                                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-bold text-gray-700"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pauta / Tópico</label>
                                        <input
                                            type="text"
                                            placeholder="Ex: Reunião sobre desempenho, Reclamação..."
                                            value={crmForm.topic}
                                            onChange={(e) => setCrmForm({ ...crmForm, topic: e.target.value })}
                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-bold text-gray-700"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Combinados / Resoluções</label>
                                        <textarea
                                            rows={4}
                                            placeholder="Descreva o que foi acordado com o aluno/família..."
                                            value={crmForm.agreements}
                                            onChange={(e) => setCrmForm({ ...crmForm, agreements: e.target.value })}
                                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-medium text-gray-700 resize-none"
                                        />
                                    </div>
                                </div>

                                {/* Footer */}
                                <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                                    <Button variant="secondary" onClick={() => setIsCrmModalOpen(false)}>Cancelar</Button>
                                    <Button
                                        onClick={handleSaveCrmAttendance}
                                        disabled={crmLoading}
                                        className="!bg-blue-950 hover:!bg-black text-white font-bold px-8 py-2.5 rounded-xl shadow-lg flex items-center gap-2"
                                    >
                                        {crmLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Save className="w-5 h-5" /> Salvar Registro</>}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ACCESS CONTROL VIEW */}
                    {activeTab === 'access_control' && (
                        <div className="animate-fade-in-up">
                            <div className="flex justify-between items-center mb-6 border-b border-gray-200 pb-4">
                                <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                                    <LogOut className="w-6 h-6 text-blue-950 rotate-90" />
                                    Controle de Acessos (Entradas/Saídas)
                                </h3>
                                <Button
                                    onClick={() => setIsAccessModalOpen(true)}
                                    className="!bg-blue-950 hover:!bg-black text-white font-bold px-6 py-2 rounded-xl shadow-lg flex items-center gap-2 transition-all"
                                >
                                    <Plus className="w-5 h-5" /> Novo Registro
                                </Button>
                            </div>

                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden mb-8">
                                <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                    <AlertCircle className="w-5 h-5 text-blue-600" />
                                    <span className="text-sm font-bold text-gray-600 uppercase tracking-widest">Histórico de Acessos (Últimos 50)</span>
                                    <div className="ml-auto relative">
                                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <input
                                            type="text"
                                            placeholder="Buscar por nome ou código..."
                                            value={accessListSearch}
                                            onChange={(e) => setAccessListSearch(e.target.value)}
                                            className="pl-9 pr-4 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-100 focus:border-blue-300 w-64 transition-all"
                                        />
                                    </div>
                                </div>

                                {accessLoading ? (
                                    <div className="p-12 text-center text-gray-400">
                                        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
                                        <p className="text-sm font-medium">Carregando registros...</p>
                                    </div>
                                ) : accessRecords.length === 0 ? (
                                    <div className="p-12 text-center text-gray-400 italic">
                                        Nenhum registro de acesso encontrado.
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-gray-50/50 text-[10px] uppercase tracking-wider text-gray-500 font-bold border-b border-gray-100">
                                                    <th className="px-6 py-4">Data</th>
                                                    <th className="px-6 py-4">Horário</th>
                                                    <th className="px-6 py-4">Aluno</th>
                                                    <th className="px-6 py-4">Tipo</th>
                                                    <th className="px-6 py-4">Motivo / Autorizador</th>
                                                    <th className="px-6 py-4 text-right">Ações</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {accessRecords
                                                    .filter(record => {
                                                        const searchLower = accessListSearch.toLowerCase();
                                                        return (
                                                            record.studentName?.toLowerCase().includes(searchLower) ||
                                                            record.studentId?.toLowerCase().includes(searchLower) ||
                                                            record.studentCode?.toLowerCase().includes(searchLower)
                                                        );
                                                    })
                                                    .map(record => (
                                                        <tr key={record.id} className="hover:bg-gray-50/50 transition-colors group">
                                                            <td className="px-6 py-4 whitespace-nowrap">
                                                                <div className="text-xs font-bold text-gray-600">
                                                                    {new Date(record.timestamp).toLocaleDateString()}
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-4 whitespace-nowrap">
                                                                <div className="text-xs font-bold text-blue-950 bg-blue-50 px-2 py-1 rounded-lg inline-block">
                                                                    {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                </div>
                                                                {record.exitTime && (
                                                                    <div className="text-[10px] font-bold text-green-700 mt-1 block">
                                                                        Saída: {new Date(record.exitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="px-6 py-4">
                                                                <div className="text-sm font-bold text-gray-800">{record.studentName}</div>
                                                                <div className="text-[10px] text-gray-500 uppercase font-bold tracking-tight">
                                                                    <span className="text-blue-600">COD: {record.studentCode || record.code || '---'}</span> • {record.studentGrade || record.gradeLevel || '---'} • Turma {record.studentClass || record.schoolClass || '---'} • {SHIFT_LABELS[(record.studentShift || record.shift) as SchoolShift] || (record.studentShift || record.shift) || '---'}
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-4 whitespace-nowrap">
                                                                <span className={`inline-flex px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border-2 ${record.type === 'Entrada Tardia'
                                                                    ? 'bg-blue-50 text-blue-900 border-blue-100'
                                                                    : 'bg-orange-100 text-orange-900 border-orange-200'
                                                                    }`}>
                                                                    {record.type}
                                                                </span>
                                                            </td>
                                                            <td className="px-6 py-4">
                                                                <div className="text-sm text-gray-700 font-bold mb-0.5">{record.reason}</div>
                                                                <div className="text-[10px] text-gray-500 font-medium italic">
                                                                    {record.type === 'Entrada Tardia' ? 'Registrado por: ' : 'Autorizado por: '}<span className="text-gray-700 not-italic font-bold">{record.authorizer}</span> ({record.authorizerRelation})
                                                                </div>
                                                                {record.type === 'Entrada Tardia' && record.hasProof && (
                                                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 bg-green-50 text-green-800 border border-green-200 rounded-full text-[9px] font-bold uppercase tracking-wide">
                                                                        <Check className="w-2.5 h-2.5" />
                                                                        Comprovante apresentado
                                                                    </span>
                                                                )}
                                                                {record.type === 'Entrada Tardia' && !record.hasProof && (
                                                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 bg-gray-50 text-gray-400 border border-gray-200 rounded-full text-[9px] font-bold uppercase tracking-wide">
                                                                        Sem comprovante
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-6 py-4 text-right whitespace-nowrap">
                                                                <button
                                                                    onClick={() => handleDeleteAccessRecord(record.id)}
                                                                    className="p-2 text-gray-300 hover:text-red-600 transition-all hover:bg-red-50 rounded-full group-hover:opacity-100"
                                                                    title="Excluir Registro"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ACCESS CONTROL MODAL */}
                    {isAccessModalOpen && (
                        <div className="fixed inset-0 bg-blue-950/40 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-fade-in-up">
                            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
                                {/* Header - Simplified as per user request */}
                                <div className="p-6 pb-0 flex justify-between items-start">
                                    <div className="flex flex-col">
                                        <h2 className="text-xl font-bold text-gray-800 leading-tight">Registrar Acesso</h2>
                                        <p className="text-gray-500 text-[10px] uppercase font-bold tracking-widest mt-0.5">Exceção de horário para aluno(a)</p>
                                    </div>
                                    <button onClick={() => setIsAccessModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full transition-all text-gray-400 hover:text-red-500">
                                        <X className="w-6 h-6" />
                                    </button>
                                </div>

                                <div className="p-6 overflow-y-auto space-y-6">
                                    {/* Type Selection */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <button
                                            onClick={() => setAccessForm({ ...accessForm, type: 'Saída Antecipada' })}
                                            className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 group ${accessForm.type === 'Saída Antecipada'
                                                ? 'border-orange-200 bg-orange-100 shadow-sm'
                                                : 'border-gray-100 hover:border-gray-200 bg-gray-50/50'
                                                }`}
                                        >
                                            <div className={`p-3 rounded-full transition-colors ${accessForm.type === 'Saída Antecipada' ? 'bg-orange-200' : 'bg-gray-100'}`}>
                                                <LogOut className={`w-6 h-6 ${accessForm.type === 'Saída Antecipada' ? 'text-orange-900' : 'text-gray-400'}`} />
                                            </div>
                                            <span className={`text-[10px] uppercase tracking-widest font-bold ${accessForm.type === 'Saída Antecipada' ? 'text-orange-900' : 'text-gray-500'}`}>Saída Antecipada</span>
                                        </button>
                                        <button
                                            onClick={() => setAccessForm({ ...accessForm, type: 'Entrada Tardia' })}
                                            className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 group ${accessForm.type === 'Entrada Tardia'
                                                ? 'border-blue-100 bg-blue-50 shadow-sm'
                                                : 'border-gray-100 hover:border-gray-200 bg-gray-50/50'
                                                }`}
                                        >
                                            <div className={`p-3 rounded-full transition-colors ${accessForm.type === 'Entrada Tardia' ? 'bg-blue-100' : 'bg-gray-100'}`}>
                                                <Clock className={`w-6 h-6 ${accessForm.type === 'Entrada Tardia' ? 'text-blue-900' : 'text-gray-400'}`} />
                                            </div>
                                            <span className={`text-[10px] uppercase tracking-widest font-bold ${accessForm.type === 'Entrada Tardia' ? 'text-blue-900' : 'text-gray-500'}`}>Entrada Tardia</span>
                                        </button>
                                    </div>

                                    {/* Student Search */}
                                    <div className="space-y-2 relative">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Localizar Aluno</label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                placeholder="Nome ou Código do aluno..."
                                                value={accessStudentSearch}
                                                onChange={(e) => handleSearchStudentsForAccess(e.target.value)}
                                                className="w-full pl-4 pr-12 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-bold text-gray-800 placeholder:text-gray-400"
                                            />
                                            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                        </div>

                                        {accessFilteredStudents.length > 0 && (
                                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-2xl shadow-2xl z-50 overflow-hidden ring-1 ring-black/5 animate-fade-in-up">
                                                {accessFilteredStudents.map(s => (
                                                    <button
                                                        key={s.id}
                                                        onClick={() => {
                                                            setAccessSelectedStudent(s);
                                                            setAccessFilteredStudents([]);
                                                            setAccessStudentSearch(s.name);
                                                        }}
                                                        className="w-full p-4 text-left hover:bg-blue-50 transition-colors border-b border-gray-50 last:border-0 flex items-center justify-between"
                                                    >
                                                        <div>
                                                            <div className="text-sm font-bold text-gray-800">{s.name}</div>
                                                            <div className="text-[10px] text-gray-500 font-bold uppercase tracking-tight">
                                                                <span className="text-blue-600 font-black">COD: {s.code || '---'}</span> • {s.gradeLevel} • Turma {s.schoolClass}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleAuthorizeDeparture(s);
                                                                }}
                                                                className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-[10px] font-black uppercase rounded-lg shadow-sm transition-all flex items-center gap-1 group-hover:scale-105"
                                                                title="Autorizar Saída Direta"
                                                            >
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                                Autorizar
                                                            </button>
                                                            <ChevronRight className="w-5 h-5 text-blue-200" />
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Reason and Authorizer */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                                                {accessForm.type === 'Entrada Tardia' ? 'Motivo do Atraso' : 'Motivo da Saída'}
                                            </label>
                                            <input
                                                type="text"
                                                placeholder={accessForm.type === 'Entrada Tardia' ? "Trânsito, problema mecânico..." : "Consulta médica, viagem..."}
                                                value={accessForm.reason}
                                                onChange={(e) => setAccessForm({ ...accessForm, reason: e.target.value })}
                                                className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-950 outline-none border-dashed transition-all font-medium"
                                            />

                                            {/* Quick Reasons for Late Entry */}
                                            {accessForm.type === 'Entrada Tardia' && (
                                                <div className="flex flex-wrap gap-1 mt-2">
                                                    {['Trânsito', 'Consulta Médica', 'Acordou Tarde', 'Transporte', 'Família'].map(r => (
                                                        <button
                                                            key={r}
                                                            onClick={() => setAccessForm({ ...accessForm, reason: r })}
                                                            className="px-2 py-1 bg-white border border-gray-100 rounded-full text-[9px] font-bold text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"
                                                        >
                                                            {r}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                                                {accessForm.type === 'Entrada Tardia' ? 'Informado por / Acompanhado por' : 'Nome do Autorizador'}
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="Quem informou ou acompanhou?"
                                                value={accessForm.authorizer}
                                                onChange={(e) => setAccessForm({ ...accessForm, authorizer: e.target.value })}
                                                className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-950 outline-none border-dashed transition-all font-medium"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Parentesco / Vínculo</label>
                                            <select
                                                value={accessForm.authorizerRelation}
                                                onChange={(e) => setAccessForm({ ...accessForm, authorizerRelation: e.target.value })}
                                                className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-950 outline-none transition-all font-bold text-blue-950"
                                            >
                                                <option value="Pai">Pai</option>
                                                <option value="Mãe">Mãe</option>
                                                <option value="Responsável Legal">Responsável Legal</option>
                                                <option value="Próprio Aluno">Próprio Aluno (Maior de idade)</option>
                                                <option value="Outro">Outro</option>
                                            </select>
                                        </div>

                                        {accessForm.type === 'Entrada Tardia' && (
                                            <div className="space-y-2 flex flex-col justify-end">
                                                <label className="flex items-center gap-3 p-3 bg-blue-50/50 border border-blue-100 rounded-2xl cursor-pointer hover:bg-blue-50 transition-all select-none group">
                                                    <div className="relative">
                                                        <input
                                                            type="checkbox"
                                                            checked={accessForm.hasProof}
                                                            onChange={(e) => setAccessForm({ ...accessForm, hasProof: e.target.checked })}
                                                            className="hidden"
                                                        />
                                                        {/* Switch Track */}
                                                        <div className={`w-14 h-7 rounded-full transition-all duration-300 ease-in-out shadow-inner flex items-center relative px-1 ${accessForm.hasProof ? 'bg-blue-950' : 'bg-gray-300'}`}>
                                                            {/* Icons behind the ball */}
                                                            <div className="absolute inset-0 flex items-center justify-between px-2.5 pointer-events-none">
                                                                <Check className={`w-3 h-3 text-white transition-opacity duration-300 ${accessForm.hasProof ? 'opacity-100' : 'opacity-0'}`} />
                                                                <X className={`w-3 h-3 text-gray-500 transition-opacity duration-300 ${accessForm.hasProof ? 'opacity-0' : 'opacity-100'}`} />
                                                            </div>

                                                            {/* Large Sliding Ball */}
                                                            <div
                                                                className="w-6 h-6 bg-white rounded-full shadow-md transition-all duration-300 ease-in-out"
                                                                style={{ transform: accessForm.hasProof ? 'translateX(24px)' : 'translateX(0px)' }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <span className="text-xs font-bold text-blue-950 ml-1 uppercase">Apresentou Comprovante?</span>
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Footer */}
                                <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                                    <Button variant="secondary" onClick={() => setIsAccessModalOpen(false)}>Cancelar</Button>
                                    <Button
                                        onClick={handleSaveAccessRecord}
                                        disabled={accessLoading || !accessSelectedStudent}
                                        className="!bg-blue-950 hover:!bg-black text-white font-bold px-8 py-3 rounded-2xl shadow-xl flex items-center gap-2 transform active:scale-95 transition-all"
                                    >
                                        {accessLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Save className="w-5 h-5" /> Confirmar Registro</>}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SCHEDULE VIEW */}
                    {activeTab === 'schedule' && (
                        <div className="animate-fade-in-up">
                            <h3 className="text-xl font-bold mb-4 text-gray-800 border-b border-gray-200 pb-2 flex items-center gap-2 print:hidden">
                                <Clock className="w-6 h-6 text-blue-950" />
                                Consulta de Grades Horárias
                            </h3>

                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8 print:p-0 print:border-none print:shadow-none print:bg-transparent">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 print:hidden">
                                    {/* GRADE FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Selecione a Série</label>
                                        <select
                                            value={scheduleGrade}
                                            onChange={(e) => setScheduleGrade(e.target.value)}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {academicGrades
                                                .filter(g => g.isActive)
                                                .filter(g => {
                                                    // Filter based on coordinator competence
                                                    if (coordinator.segment === CoordinationSegment.GERAL || !coordinator.segment) return true;
                                                    const infantilFund1 = ['seg_infantil', 'seg_fund_1'];
                                                    const fund2Medio = ['seg_fund_2', 'seg_medio'];
                                                    if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) return infantilFund1.includes(g.segmentId);
                                                    return fund2Medio.includes(g.segmentId);
                                                })
                                                .sort((a, b) => a.order - b.order)
                                                .map(g => (
                                                    <option key={g.id} value={g.name || (g as any).label}>{g.name || (g as any).label}</option>
                                                ))
                                            }
                                        </select>
                                    </div>

                                    {/* CLASS FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Selecione a Turma</label>
                                        <select
                                            value={scheduleClass}
                                            onChange={(e) => setScheduleClass(e.target.value)}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {SCHOOL_CLASSES_OPTIONS.map(c => (
                                                <option key={c.value} value={c.value}>{c.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* SHIFT FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Selecione o Turno</label>
                                        <select
                                            value={scheduleShift}
                                            onChange={(e) => setScheduleShift(e.target.value)}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {SCHOOL_SHIFTS_LIST.map(s => (
                                                <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {scheduleGrade && scheduleClass && scheduleShift ? (
                                    <ScheduleTimeline
                                        unit={currentUnit || ''}
                                        grade={scheduleGrade}
                                        schoolClass={scheduleClass}
                                        shift={scheduleShift}
                                        title={`Grade Horária - ${currentUnit}`}
                                    />
                                ) : (
                                    <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                                        <Clock className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                                        <p className="text-gray-500 font-medium">Selecione Série, Turma e Turno para visualizar a grade.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* GRADE ENTRY VIEW (coordinator can post/correct grades) */}
                    {activeTab === 'grade_entry' && coordinator.unit !== 'all' && (
                        <CoordinatorGradeEntry
                            coordinator={coordinator}
                            unit={String(coordinator.unit)}
                            academicSettings={academicSettings}
                            academicGrades={academicGrades}
                            academicSubjects={academicSubjects}
                            matrices={matrices}
                            classSchedules={classSchedules}
                            onCreateNotification={onCreateNotification}
                        />
                    )}

                    {/* GRADE REPORT VIEW */}
                    {activeTab === 'grade_report' && (
                        <div className="animate-fade-in-up">
                            <h3 className="text-xl font-bold mb-4 text-gray-800 border-b border-gray-200 pb-2 flex items-center gap-2 print:hidden">
                                <FileSpreadsheet className="w-6 h-6 text-blue-950" />
                                Relatório de Notas por Série
                            </h3>

                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8 print:hidden">
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                                    {/* GRADE FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Série</label>
                                        <select
                                            value={reportGradeFilter}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setReportGradeFilter(val);
                                                if (['Berçário', 'Nível I', 'Nível II', 'Nível III', 'Nível IV', 'Nível V'].includes(val) && reportBimesterFilter > 2) {
                                                    setReportBimesterFilter(1);
                                                }
                                            }}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {academicGrades
                                                .filter(g => g.isActive)
                                                .filter(g => {
                                                    // Filter based on coordinator competence
                                                    if (coordinator.segment === CoordinationSegment.GERAL || !coordinator.segment) return true;
                                                    const infantilFund1 = ['seg_infantil', 'seg_fund_1'];
                                                    const fund2Medio = ['seg_fund_2', 'seg_medio'];
                                                    if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) return infantilFund1.includes(g.segmentId);
                                                    return fund2Medio.includes(g.segmentId);
                                                })
                                                .sort((a, b) => a.order - b.order)
                                                .map(g => (
                                                    <option key={g.id} value={g.name || (g as any).label}>{g.name || (g as any).label}</option>
                                                ))
                                            }
                                        </select>
                                    </div>

                                    {/* CLASS FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turma</label>
                                        <select
                                            value={reportClassFilter}
                                            onChange={(e) => setReportClassFilter(e.target.value)}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {SCHOOL_CLASSES_OPTIONS.map(c => (
                                                <option key={c.value} value={c.value}>{c.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* SHIFT FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turno</label>
                                        <select
                                            value={reportShiftFilter}
                                            onChange={(e) => setReportShiftFilter(e.target.value)}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            <option value="">-- Selecione --</option>
                                            {SCHOOL_SHIFTS_LIST.map(s => (
                                                <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* BIMESTER FILTER */}
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">
                                            {['Berçário', 'Nível I', 'Nível II', 'Nível III', 'Nível IV', 'Nível V'].includes(reportGradeFilter) ? 'Semestre' : 'Bimestre'}
                                        </label>
                                        <select
                                            value={reportBimesterFilter}
                                            onChange={(e) => setReportBimesterFilter(Number(e.target.value))}
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                        >
                                            {['Berçário', 'Nível I', 'Nível II', 'Nível III', 'Nível IV', 'Nível V'].includes(reportGradeFilter) ? (
                                                [1, 2].map(num => (
                                                    <option key={num} value={num}>{num}º Semestre</option>
                                                ))
                                            ) : (
                                                [1, 2, 3, 4].map(num => (
                                                    <option key={num} value={num}>{num}º Bimestre</option>
                                                ))
                                            )}
                                        </select>
                                    </div>

                                    <div className="md:col-span-4 mt-2">
                                        <Button
                                            onClick={handleFetchGradeReport}
                                            disabled={reportLoading}
                                            className="w-full py-3 !bg-blue-950 hover:!bg-black text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                                        >
                                            {reportLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                                            {reportLoading ? 'Gerando Relatório...' : 'Gerar Relatório'}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <CoordinatorGradeReport
                                students={reportStudents}
                                grades={reportGrades}
                                selectedBimester={reportBimesterFilter}
                                selectedGrade={reportGradeFilter}
                                selectedClass={reportClassFilter}
                                selectedShift={reportShiftFilter}
                                unit={currentUnit}
                                academicSubjects={academicSubjects}
                                matrices={matrices}
                                earlyChildhoodReports={earlyChildhoodReports}
                                year={academicSettings?.year || new Date().getFullYear()}
                            />
                        </div>
                    )}

                    {/* ABSENCE REPORT VIEW */}
                    {activeTab === 'absence_report' && (
                        <div className="animate-fade-in-up">
                            <h3 className="text-xl font-bold mb-4 text-gray-800 border-b border-gray-200 pb-2 flex items-center gap-2 print:hidden">
                                <FileSpreadsheet className="w-6 h-6 text-orange-600" />
                                Relatório de Faltas
                            </h3>

                            {/* TABS SELECTOR (BIMESTER vs DAILY) */}
                            <div className="flex border-b border-gray-200 mb-6 gap-2 print:hidden">
                                <button
                                    onClick={() => setAbsenceReportSubTab('bimester')}
                                    className={`pb-3 px-5 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
                                        absenceReportSubTab === 'bimester'
                                            ? 'border-orange-600 text-orange-600'
                                            : 'border-transparent text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    <FileSpreadsheet className="w-4 h-4" />
                                    Por Série / Bimestre
                                </button>
                                <button
                                    onClick={() => setAbsenceReportSubTab('daily')}
                                    className={`pb-3 px-5 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
                                        absenceReportSubTab === 'daily'
                                            ? 'border-orange-600 text-orange-600'
                                            : 'border-transparent text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    <CalendarIcon className="w-4 h-4" />
                                    Faltas do Dia (Diário)
                                </button>
                            </div>

                            {/* SUB-TAB 1: BIMESTER REPORT */}
                            {absenceReportSubTab === 'bimester' && (
                                <>
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8 print:hidden">
                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Série</label>
                                                <select
                                                    value={reportGradeFilter}
                                                    onChange={(e) => setReportGradeFilter(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    <option value="">-- Selecione --</option>
                                                    {academicGrades
                                                        .filter(g => g.isActive)
                                                        .filter(g => {
                                                            if (['seg_infantil'].includes(g.segmentId)) return false;
                                                            if (coordinator.segment === CoordinationSegment.GERAL || !coordinator.segment) return true;
                                                            const infantilFund1 = ['seg_infantil', 'seg_fund_1'];
                                                            const fund2Medio = ['seg_fund_2', 'seg_medio'];
                                                            if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) return infantilFund1.includes(g.segmentId);
                                                            return fund2Medio.includes(g.segmentId);
                                                        })
                                                        .sort((a, b) => a.order - b.order)
                                                        .map(g => (
                                                            <option key={g.id} value={g.name || (g as any).label}>{g.name || (g as any).label}</option>
                                                        ))
                                                    }
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turma</label>
                                                <select
                                                    value={reportClassFilter}
                                                    onChange={(e) => setReportClassFilter(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    <option value="">-- Selecione --</option>
                                                    {SCHOOL_CLASSES_OPTIONS.map(c => (
                                                        <option key={c.value} value={c.value}>{c.label}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turno</label>
                                                <select
                                                    value={reportShiftFilter}
                                                    onChange={(e) => setReportShiftFilter(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    <option value="">-- Selecione --</option>
                                                    {SCHOOL_SHIFTS_LIST.map(s => (
                                                        <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Bimestre</label>
                                                <select
                                                    value={reportBimesterFilter}
                                                    onChange={(e) => setReportBimesterFilter(Number(e.target.value))}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    {[1, 2, 3, 4].map(num => (
                                                        <option key={num} value={num}>{num}º Bimestre</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="md:col-span-4 mt-2">
                                                <Button
                                                    onClick={handleFetchAbsenceReport}
                                                    disabled={absenceLoading}
                                                    className="w-full py-3 !bg-blue-950 hover:!bg-black text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                                                >
                                                    {absenceLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                                                    {absenceLoading ? 'Gerando Relatório...' : 'Gerar Relatório'}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>

                                    <CoordinatorAbsenceReport
                                        students={absenceStudents}
                                        grades={absenceGrades}
                                        attendanceRecords={absenceAttendance}
                                        selectedBimester={reportBimesterFilter}
                                        selectedGrade={reportGradeFilter}
                                        selectedClass={reportClassFilter}
                                        selectedShift={reportShiftFilter}
                                        unit={currentUnit}
                                        academicSubjects={academicSubjects}
                                        matrices={matrices}
                                        academicSettings={academicSettings}
                                        calendarEvents={calendarEvents}
                                        classSchedules={classSchedules}
                                        year={academicSettings?.year || new Date().getFullYear()}
                                    />
                                </>
                            )}

                            {/* SUB-TAB 2: DAILY REPORT */}
                            {absenceReportSubTab === 'daily' && (
                                <>
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8 print:hidden">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Data do Relatório</label>
                                                <input
                                                    type="date"
                                                    value={dailyReportDate}
                                                    onChange={(e) => setDailyReportDate(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turno</label>
                                                <select
                                                    value={dailyReportShift}
                                                    onChange={(e) => setDailyReportShift(e.target.value)}
                                                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none"
                                                >
                                                    <option value="all">Todos os Turnos</option>
                                                    {SCHOOL_SHIFTS_LIST.map(s => (
                                                        <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <Button
                                                    onClick={handleFetchDailyAbsenceReport}
                                                    disabled={dailyReportLoading}
                                                    className="w-full py-2.5 !bg-blue-950 hover:!bg-black text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                                                >
                                                    {dailyReportLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                                                    {dailyReportLoading ? 'Gerando Relatório Diário...' : 'Gerar Relatório Diário'}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>

                                    {dailyReportGenerated && (
                                        <CoordinatorDailyAbsenceReport
                                            date={dailyReportDate}
                                            unit={currentUnit}
                                            shiftFilter={dailyReportShift}
                                            absentStudents={dailyAbsentStudents}
                                            academicGrades={academicGrades}
                                        />
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {/* LOST AND FOUND VIEW */}
                    {activeTab === 'lost_found' && (
                        <CoordinatorLostFoundView unit={currentUnit as SchoolUnit} />
                    )}

                    {/* PHOTO ZOOM MODAL */}
                    {zoomedPhoto && (
                        <div 
                            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-4 cursor-zoom-out"
                            onClick={() => setZoomedPhoto(null)}
                        >
                            <div 
                                className="relative bg-white rounded-2xl shadow-2xl max-w-sm w-full animate-zoom-in cursor-default"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button 
                                    className="absolute -top-3 -right-3 bg-red-600 text-white rounded-full p-2 shadow-xl hover:bg-red-700 transition-colors z-20 flex items-center justify-center"
                                    onClick={() => setZoomedPhoto(null)}
                                >
                                    <X className="w-5 h-5" />
                                </button>
                                
                                <div className="aspect-[3/4] w-full rounded-t-2xl overflow-hidden bg-gray-100 shadow-inner">
                                    <img 
                                        src={zoomedPhoto.url} 
                                        alt={zoomedPhoto.name} 
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                
                                <div className="mt-4 pb-6 px-4 text-center">
                                    <h4 className="font-bold text-gray-800 text-lg leading-tight uppercase tracking-tight">{zoomedPhoto.name}</h4>
                                    <p className="text-xs text-blue-900/60 font-bold uppercase mt-1 tracking-widest">{zoomedPhoto.title}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* GLOBAL DIALOG */}
                    {dialogConfig.isOpen && (
                        <Dialog
                            {...dialogConfig}
                            onConfirm={() => {
                                closeDialog();
                                dialogConfig.onConfirm?.();
                            }}
                            onCancel={closeDialog}
                        />
                    )}
                </main>
            </div >

            {/* Modal de Ampliação de Foto do Aluno (Aba Gerenciar Licenças) */}
            {licensePhotoModal.isOpen && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[120] flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setLicensePhotoModal({ isOpen: false, url: '', name: '' })}
                >
                    <div
                        className="relative max-w-[220px] w-full animate-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setLicensePhotoModal({ isOpen: false, url: '', name: '' })}
                            className="absolute -top-3 -right-3 z-10 bg-white text-gray-700 rounded-full p-1.5 shadow-lg hover:bg-gray-100 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={licensePhotoModal.url}
                            alt={licensePhotoModal.name}
                            className="w-full h-auto rounded-xl border-4 border-white shadow-2xl"
                            style={{ aspectRatio: '3/4', objectFit: 'cover' }}
                        />
                        <p className="text-white text-center text-sm font-bold mt-3 drop-shadow">{licensePhotoModal.name}</p>
                    </div>
                </div>
            )}

            {/* Modal de Ampliação de Foto do Aluno (Lista de Chamada) */}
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

            {/* Modal de Correção Rápida de Nota (Pendências de Notas) */}
            {quickEditTarget && (
                <CoordinatorQuickGradeEditModal
                    student={quickEditTarget.student}
                    grade={quickEditTarget.grade}
                    coordinator={coordinator}
                    academicSubjects={academicSubjects}
                    academicSettings={academicSettings}
                    onClose={() => setQuickEditTarget(null)}
                    onCreateNotification={onCreateNotification}
                    onSaved={(updatedGrade) => {
                        const sid = quickEditTarget.student.id;
                        setPendingGradesMap(prev => {
                            const nextList = (prev[sid] || []).filter(g => g.id !== updatedGrade.id);
                            if (nextList.length === 0) {
                                setPendingGradesStudents(prevS => prevS.filter(s => s.id !== sid));
                            }
                            return { ...prev, [sid]: nextList };
                        });
                        setAllStudentGradesMap(prev => {
                            const cur = prev[sid] || [];
                            const exists = cur.some(g => g.id === updatedGrade.id);
                            const next = exists
                                ? cur.map(g => g.id === updatedGrade.id ? (updatedGrade as any) : g)
                                : [...cur, updatedGrade as any];
                            return { ...prev, [sid]: next };
                        });
                        setQuickEditTarget(null);
                    }}
                />
            )}

            {/* Modal de Aviso sobre Lançamento e Correção de Notas */}
            {showGradeEntryNotice && (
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
                                <h3 className="text-lg font-bold text-gray-900 leading-tight">Lançamento &amp; Correção de Notas</h3>
                            </div>
                        </div>

                        <div className="space-y-3 text-gray-600 text-sm leading-relaxed mb-6">
                            <p>
                                Prezado(a) coordenador(a), agora você tem autonomia para lançar notas faltantes ou corrigir notas diretamente pelo aplicativo:
                            </p>
                            <p className="bg-blue-50 border-l-4 border-blue-500 p-3 text-blue-900 rounded-r-lg font-medium">
                                Use o novo menu <strong>"Lançar / Corrigir Notas"</strong> na tela inicial ou o botão <strong>"Corrigir"</strong> dentro de <strong>Pendências de Notas</strong>.
                            </p>
                            <p>
                                Todas as alterações ficam registradas automaticamente no histórico com o nome do(a) responsável, data e motivo, e o(a) professor(a) será avisado(a) caso tente editar uma nota alterada pela coordenação.
                            </p>
                        </div>

                        <div className="flex flex-col gap-2">
                            <button
                                onClick={() => setShowGradeEntryNotice(false)}
                                className="w-full px-4 py-2.5 bg-blue-900 hover:bg-blue-950 text-white rounded-xl font-bold transition-all shadow-sm shadow-blue-900/10 text-sm"
                            >
                                Entendi, obrigado!
                            </button>
                            <button
                                onClick={() => {
                                    try { localStorage.setItem(`hideCoordGradeEntryNotice_${coordinator.id}`, 'true'); } catch {}
                                    setShowGradeEntryNotice(false);
                                }}
                                className="w-full px-4 py-2 text-gray-500 hover:text-gray-700 rounded-xl font-semibold transition-colors text-xs text-center"
                            >
                                Não mostrar este aviso novamente
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Boletim do Coordenador */}
            {reportModalOpen && selectedReportStudent && (
                <CoordinatorStudentReportModal
                    isOpen={reportModalOpen}
                    onClose={() => {
                        setReportModalOpen(false);
                        setSelectedReportStudent(null);
                        setInitialShowLicenseModal(false);
                        setOnlyLicenseModal(false);
                    }}
                    student={selectedReportStudent}
                    academicSettings={academicSettings}
                    calendarEvents={calendarEvents}
                    earlyChildhoodReports={earlyChildhoodReports}
                    initialOpenLicenseModal={initialShowLicenseModal}
                    onlyLicense={onlyLicenseModal}
                />
            )}
        </div >
    );
};

export default CoordinatorDashboard;
