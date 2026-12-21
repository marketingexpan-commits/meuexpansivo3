import React, { useMemo, useState } from 'react';
import { db } from '../firebaseConfig';
import { Student, GradeEntry, BimesterData, AcademicSubject, AcademicGrade, CurriculumMatrix, UnitContact, SHIFT_LABELS, SchoolShift, CoordinationSegment } from '../types';
import { SCHOOL_SHIFTS_LIST, SCHOOL_CLASSES_OPTIONS, getCurriculumSubjects, calculateBimesterMedia, calculateFinalData } from '../constants';
import { normalizeClass, normalizeShift, parseGradeLevel } from '../utils/academicUtils';
import { getSubjectLabel } from '../utils/subjectUtils';
import { Edit, Search, Save, History, Loader2, AlertTriangle, X } from 'lucide-react';

interface Props {
    coordinator: UnitContact;
    unit: string;
    academicSettings?: any;
    academicGrades: AcademicGrade[];
    academicSubjects: AcademicSubject[];
    matrices: CurriculumMatrix[];
    classSchedules?: any[];
    onCreateNotification?: (title: string, message: string, studentId?: string, teacherId?: string, coordinatorId?: string) => Promise<void>;
}

type StageKey = '1' | '2' | '3' | '4' | 'final';
interface RowEdit { nota?: string; rec?: string; pf?: string }
interface HistoryItem {
    id: string; studentId: string; studentName: string; field: string; bimester: number | null;
    oldValue: number | null; newValue: number | null; action: string; reason?: string;
    coordinatorName?: string; actorRole?: 'coordinator' | 'teacher'; actorName?: string; timestamp: string;
}

const EMPTY_BIM = (): BimesterData => ({ nota: null, recuperacao: null, media: -1, faltas: 0 });
const EARLY = ['Berçário', 'Nível I', 'Nível II', 'Nível III', 'Nível IV', 'Nível V'];

const parseVal = (raw: string | undefined): number | null | 'invalid' => {
    if (raw === undefined) return null;
    const t = raw.trim().replace(',', '.');
    if (t === '') return null;
    const n = Number(t);
    if (isNaN(n) || n < 0 || n > 10) return 'invalid';
    return Math.round(n * 10) / 10;
};
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const fmtDate = (iso?: string) => { try { return iso ? new Date(iso).toLocaleDateString('pt-BR') : ''; } catch { return ''; } };

export const CoordinatorGradeEntry: React.FC<Props> = ({
    coordinator, unit, academicSettings, academicGrades, academicSubjects, matrices, classSchedules = [], onCreateNotification
}) => {
    const [gradeName, setGradeName] = useState('');
    const [klass, setKlass] = useState('');
    const [shift, setShift] = useState('');
    const [stage, setStage] = useState<StageKey>('1');
    const [subjectId, setSubjectId] = useState('');

    const [students, setStudents] = useState<Student[]>([]);
    const [grades, setGrades] = useState<GradeEntry[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [edits, setEdits] = useState<Record<string, RowEdit>>({});
    const [reason, setReason] = useState('');
    const [history, setHistory] = useState<HistoryItem[] | null>(null);
    const [historyLoading, setHistoryLoading] = useState(false);

    const year = academicSettings?.year || new Date().getFullYear();
    const isYearFinished = useMemo(() => {
        const b4 = academicSettings?.bimesters?.find((b: any) => b.number === 4);
        return b4 ? new Date().toLocaleDateString('en-CA') > b4.endDate : false;
    }, [academicSettings]);

    const allowedGrades = useMemo(() => academicGrades
        .filter(g => g.isActive)
        .filter(g => !EARLY.includes(g.name || (g as any).label))
        .filter(g => {
            if (coordinator.segment === CoordinationSegment.GERAL || !coordinator.segment) return true;
            const infantilFund1 = ['seg_infantil', 'seg_fund_1'];
            const fund2Medio = ['seg_fund_2', 'seg_medio'];
            if (coordinator.segment === CoordinationSegment.INFANTIL_FUND1) return infantilFund1.includes(g.segmentId);
            return fund2Medio.includes(g.segmentId);
        })
        .sort((a, b) => a.order - b.order), [academicGrades, coordinator.segment]);

    const resetResults = () => { setLoaded(false); setStudents([]); setGrades([]); setEdits({}); setHistory(null); setReason(''); };

    // Subjects of the class: same rule used in the student's report card (matrix + class schedule)
    const subjectOptions = useMemo(() => {
        if (!gradeName || !klass || !shift) return [] as string[];
        const list = [...getCurriculumSubjects(gradeName, academicSubjects, matrices, unit, shift, gradeName)];
        const valid = new Set<string>();
        let hasSchedule = false;
        const sGrade = parseGradeLevel(gradeName).grade;
        const sClass = normalizeClass(klass);
        classSchedules.forEach((sch: any) => {
            if (sch.schoolId && sch.schoolId !== unit) return;
            if (parseGradeLevel(sch.grade).grade === sGrade && normalizeClass(sch.class) === sClass && sch.items?.length > 0) {
                hasSchedule = true;
                sch.items.forEach((item: any) => {
                    if (!item.subject) return;
                    const obj = academicSubjects.find(s => s.id === item.subject || s.name === item.subject);
                    const id = obj ? obj.id : item.subject;
                    valid.add(id);
                    if (!list.includes(id)) list.push(id);
                });
            }
        });
        return list.filter(id => {
            const obj = academicSubjects.find(s => s.id === id);
            const name = (obj ? obj.name : id).toLowerCase();
            if (name.includes('intervalo') || name.includes('break')) return false;
            return hasSchedule ? valid.has(id) : true;
        });
    }, [gradeName, klass, shift, academicSubjects, matrices, classSchedules, unit]);

    const handleLoad = async () => {
        if (!gradeName || !klass || !shift || !subjectId) { alert('Selecione Série, Turma, Turno e Disciplina.'); return; }
        setLoading(true);
        resetResults();
        try {
            const snap = await db.collection('students')
                .where('unit', '==', unit)
                .where('enrolledYears', 'array-contains', String(year))
                .get();
            const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Student)).filter(s => {
                if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;
                if ((s as any).situacao && (s as any).situacao !== 'Ativo') return false;
                return parseGradeLevel(s.gradeLevel || '').grade === parseGradeLevel(gradeName).grade
                    && normalizeClass(s.schoolClass) === normalizeClass(klass)
                    && normalizeShift(s.shift) === normalizeShift(shift);
            }).sort((a, b) => a.name.localeCompare(b.name));

            let all: GradeEntry[] = [];
            const ids = list.map(s => s.id);
            for (let i = 0; i < ids.length; i += 30) {
                const gs = await db.collection('grades').where('studentId', 'in', ids.slice(i, i + 30)).get();
                all = [...all, ...gs.docs.map(d => ({ id: d.id, ...d.data() } as GradeEntry))];
            }
            setStudents(list);
            setGrades(all.filter(g => g.subject === subjectId));
            setLoaded(true);
        } catch (e: any) {
            console.error(e);
            alert('Erro ao buscar a turma: ' + (e?.message || 'erro desconhecido'));
        } finally {
            setLoading(false);
        }
    };

    const bimKey = stage === 'final' ? null : (`bimester${stage}` as keyof GradeEntry['bimesters']);
    const gradeOf = (sid: string) => grades.find(g => g.studentId === sid);
    const stored = (sid: string) => {
        const g = gradeOf(sid);
        const b = bimKey ? g?.bimesters?.[bimKey] : undefined;
        return { nota: b?.nota ?? null, rec: b?.recuperacao ?? null, pf: g?.recuperacaoFinal ?? null };
    };
    const setEdit = (sid: string, patch: RowEdit) => setEdits(prev => ({ ...prev, [sid]: { ...prev[sid], ...patch } }));

    const subjectLabel = getSubjectLabel(subjectId, academicSubjects);

    // Computes the list of changes to be saved
    const computeChanges = () => {
        const changes: { student: Student; field: 'nota' | 'recuperacao' | 'recuperacaoFinal'; oldValue: number | null; newValue: number | null }[] = [];
        let invalid = false;
        students.forEach(s => {
            const e = edits[s.id];
            if (!e) return;
            const st = stored(s.id);
            const check = (raw: string | undefined, old: number | null, field: 'nota' | 'recuperacao' | 'recuperacaoFinal') => {
                if (raw === undefined) return;
                const v = parseVal(raw);
                if (v === 'invalid') { invalid = true; return; }
                if (v !== old) changes.push({ student: s, field, oldValue: old, newValue: v });
            };
            if (stage === 'final') check(e.pf, st.pf, 'recuperacaoFinal');
            else { check(e.nota, st.nota, 'nota'); check(e.rec, st.rec, 'recuperacao'); }
        });
        return { changes, invalid };
    };

    const handleSave = async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            alert('Sem conexão com a internet! As notas NÃO foram salvas. Conecte-se e tente novamente.');
            return;
        }
        const { changes, invalid } = computeChanges();
        if (invalid) { alert('Existem notas inválidas. Use valores entre 0 e 10.'); return; }
        if (changes.length === 0) { alert('Nenhuma alteração para salvar.'); return; }
        const isOverwriting = changes.some(c => c.oldValue !== null);
        if (isOverwriting && !reason.trim()) { alert('Informe o motivo da alteração (obrigatório ao corrigir uma nota já lançada).'); return; }
        const stageText = stage === 'final' ? 'Prova Final' : `${stage}º Bimestre`;
        if (!window.confirm(`Confirma o lançamento/alteração de ${changes.length} nota(s) de ${subjectLabel} (${stageText}) como ${coordinator.name}?`)) return;

        setSaving(true);
        try {
            const now = new Date().toISOString();
            const byStudent = new Map<string, typeof changes>();
            changes.forEach(c => byStudent.set(c.student.id, [...(byStudent.get(c.student.id) || []), c]));

            const savedGrades: GradeEntry[] = [];
            for (const [sid, list] of byStudent.entries()) {
                const student = list[0].student;
                const existing = gradeOf(sid);
                const base = existing?.bimesters || { bimester1: EMPTY_BIM(), bimester2: EMPTY_BIM(), bimester3: EMPTY_BIM(), bimester4: EMPTY_BIM() };
                const newB: any = { ...base };
                let newRecFinal = existing?.recuperacaoFinal ?? null;
                const coordEdits: Record<string, any> = { ...(existing?.coordinatorEdits || {}) };

                list.forEach(c => {
                    const fieldKey = c.field === 'recuperacaoFinal' ? 'recuperacaoFinal' : `${bimKey}${c.field === 'recuperacao' ? '_rec' : ''}`;
                    coordEdits[fieldKey] = { coordinatorId: coordinator.id, coordinatorName: coordinator.name, at: now };
                    if (c.field === 'recuperacaoFinal') newRecFinal = c.newValue;
                });

                if (bimKey) {
                    const cur: BimesterData = newB[bimKey] || EMPTY_BIM();
                    const notaChange = list.find(c => c.field === 'nota');
                    const recChange = list.find(c => c.field === 'recuperacao');
                    newB[bimKey] = calculateBimesterMedia({
                        ...cur,
                        nota: notaChange ? notaChange.newValue : (cur.nota ?? null),
                        recuperacao: recChange ? recChange.newValue : (cur.recuperacao ?? null),
                        faltas: cur.faltas ?? 0,
                        media: 0,
                        // Coordinator entries are approved right away
                        isApproved: true,
                        isNotaApproved: true,
                        isRecuperacaoApproved: true
                    });
                }

                const sanitized: any = {};
                (['bimester1', 'bimester2', 'bimester3', 'bimester4'] as const).forEach(k => {
                    const b: BimesterData = newB[k] || EMPTY_BIM();
                    sanitized[k] = { ...b, isApproved: b.isApproved ?? true, isNotaApproved: b.isNotaApproved ?? true, isRecuperacaoApproved: b.isRecuperacaoApproved ?? true };
                });

                const finalData = calculateFinalData(sanitized, newRecFinal, isYearFinished);
                const gradeId = existing ? existing.id : `grade-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
                const gradeToSave: any = JSON.parse(JSON.stringify({
                    ...(existing || {}),
                    id: gradeId,
                    studentId: sid,
                    subject: subjectId,
                    bimesters: sanitized,
                    recuperacaoFinal: newRecFinal,
                    recuperacaoFinalApproved: stage === 'final' ? true : (existing?.recuperacaoFinalApproved ?? true),
                    ...finalData,
                    coordinatorEdits: coordEdits,
                    lastUpdated: now
                }));

                const batch = db.batch();
                batch.set(db.collection('grades').doc(gradeId), gradeToSave);
                list.forEach(c => {
                    batch.set(db.collection('grade_history').doc(), {
                        gradeId,
                        studentId: sid,
                        studentName: student.name,
                        unit,
                        gradeLevel: student.gradeLevel,
                        schoolClass: student.schoolClass,
                        subject: subjectId,
                        bimester: c.field === 'recuperacaoFinal' ? null : Number(stage),
                        field: c.field,
                        oldValue: c.oldValue,
                        newValue: c.newValue,
                        action: c.oldValue === null ? 'create' : 'update',
                        reason: reason.trim() || null,
                        coordinatorId: coordinator.id,
                        coordinatorName: coordinator.name,
                        actorRole: 'coordinator',
                        actorId: coordinator.id,
                        actorName: coordinator.name,
                        previousTeacherId: existing?.teacherId || null,
                        timestamp: now
                    });
                });
                await batch.commit();
                savedGrades.push(gradeToSave as GradeEntry);

                if (onCreateNotification) {
                    try {
                        await onCreateNotification('Nota Atualizada', `Sua nota de ${subjectLabel} foi lançada/atualizada pela coordenação.`, sid, undefined);
                        if (existing?.teacherId) {
                            await onCreateNotification('Nota alterada pela coordenação', `${coordinator.name} alterou a nota de ${subjectLabel} de ${student.name}.`, undefined, existing.teacherId);
                        }
                    } catch (e) { console.error('Erro ao notificar', e); }
                }
            }

            setGrades(prev => {
                const next = prev.filter(g => !savedGrades.some(sg => sg.id === g.id));
                return [...next, ...savedGrades];
            });
            setEdits({});
            setReason('');
            setHistory(null);
            alert(`${changes.length} nota(s) salva(s) com sucesso!`);
        } catch (e: any) {
            console.error(e);
            alert('Erro ao salvar: ' + (e?.message || 'erro desconhecido'));
        } finally {
            setSaving(false);
        }
    };

    const loadHistory = async () => {
        setHistoryLoading(true);
        try {
            const snap = await db.collection('grade_history').where('unit', '==', unit).where('subject', '==', subjectId).get();
            const ids = new Set(students.map(s => s.id));
            const items = snap.docs.map(d => ({ id: d.id, ...d.data() } as HistoryItem)).filter(h => ids.has(h.studentId));
            items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            setHistory(items.slice(0, 100));
        } catch (e: any) {
            console.error(e);
            alert('Erro ao carregar histórico: ' + (e?.message || 'erro desconhecido'));
        } finally {
            setHistoryLoading(false);
        }
    };

    const fieldLabel = (h: HistoryItem) => h.field === 'recuperacaoFinal' ? 'Prova Final' : `${h.bimester}º Bim. ${h.field === 'nota' ? 'Nota' : 'Recuperação'}`;
    const origin = (sid: string) => {
        const g = gradeOf(sid);
        if (!g) return '';
        const keys = stage === 'final' ? ['recuperacaoFinal'] : [`bimester${stage}`, `bimester${stage}_rec`];
        let latest: { label: string; at: string } | null = null;
        keys.forEach(k => {
            const ce = g.coordinatorEdits?.[k];
            if (ce?.at && (!latest || ce.at > latest.at)) {
                latest = { label: `Coord. ${ce.coordinatorName} em ${fmtDate(ce.at)}`, at: ce.at };
            }
            const te = g.teacherEdits?.[k];
            if (te?.at && (!latest || te.at > latest.at)) {
                latest = { label: `${te.teacherName ? `Prof(a). ${te.teacherName}` : 'Professor(a)'} em ${fmtDate(te.at)}`, at: te.at };
            }
        });
        if (latest) return (latest as { label: string; at: string }).label;
        const st = stored(sid);
        const has = stage === 'final' ? st.pf !== null : (st.nota !== null || st.rec !== null);
        return has ? 'Professor(a)' : '';
    };

    const selectCls = 'w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-blue-950 focus:ring-2 focus:ring-blue-950 outline-none';
    const inputCls = 'w-16 p-1.5 text-center border border-gray-300 rounded-lg text-sm font-bold focus:ring-2 focus:ring-blue-950 outline-none';
    const { changes: pendingChanges } = loaded ? computeChanges() : { changes: [] as any[] };

    return (
        <div className="animate-fade-in-up">
            <h3 className="text-xl font-bold mb-4 text-gray-800 border-b border-gray-200 pb-2 flex items-center gap-2">
                <Edit className="w-6 h-6 text-blue-950" />
                Lançar / Corrigir Notas
            </h3>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Série</label>
                        <select value={gradeName} onChange={e => { setGradeName(e.target.value); setSubjectId(''); resetResults(); }} className={selectCls}>
                            <option value="">-- Selecione --</option>
                            {allowedGrades.map(g => <option key={g.id} value={g.name || (g as any).label}>{g.name || (g as any).label}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turma</label>
                        <select value={klass} onChange={e => { setKlass(e.target.value); setSubjectId(''); resetResults(); }} className={selectCls}>
                            <option value="">-- Selecione --</option>
                            {SCHOOL_CLASSES_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Turno</label>
                        <select value={shift} onChange={e => { setShift(e.target.value); setSubjectId(''); resetResults(); }} className={selectCls}>
                            <option value="">-- Selecione --</option>
                            {SCHOOL_SHIFTS_LIST.map(s => <option key={s} value={s}>{SHIFT_LABELS[s as SchoolShift] || s}</option>)}
                        </select>
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Disciplina</label>
                        <select value={subjectId} onChange={e => { setSubjectId(e.target.value); resetResults(); }} className={selectCls} disabled={subjectOptions.length === 0}>
                            <option value="">{subjectOptions.length === 0 ? 'Selecione Série, Turma e Turno' : '-- Selecione --'}</option>
                            {subjectOptions.map(id => <option key={id} value={id}>{getSubjectLabel(id, academicSubjects)}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Bimestre / Etapa</label>
                        <select value={stage} onChange={e => { setStage(e.target.value as StageKey); setEdits({}); }} className={selectCls}>
                            <option value="1">1º Bimestre</option>
                            <option value="2">2º Bimestre</option>
                            <option value="3">3º Bimestre</option>
                            <option value="4">4º Bimestre</option>
                            <option value="final">Prova Final (Rec. Final)</option>
                        </select>
                    </div>
                </div>
                <button onClick={handleLoad} disabled={loading} className="mt-4 w-full flex items-center justify-center gap-2 p-3 bg-blue-950 text-white rounded-xl font-bold text-sm hover:bg-black transition-all disabled:opacity-60">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    Buscar Turma
                </button>
            </div>

            {loaded && students.length === 0 && (
                <div className="p-8 text-center text-gray-500 bg-white rounded-2xl border border-dashed border-gray-300">Nenhum(a) aluno(a) encontrado(a) nessa turma.</div>
            )}

            {loaded && students.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div>
                            <p className="text-sm font-bold text-gray-800">{subjectLabel} — {stage === 'final' ? 'Prova Final' : `${stage}º Bimestre`}</p>
                            <p className="text-xs text-gray-500">{students.length} aluno(s) • Lançando como <b>{coordinator.name}</b></p>
                        </div>
                        <button onClick={loadHistory} disabled={historyLoading} className="flex items-center gap-2 text-xs font-bold text-blue-950 border border-blue-950/30 rounded-lg px-3 py-2 hover:bg-blue-50">
                            {historyLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <History className="w-3 h-3" />} Ver histórico
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 text-[11px] uppercase text-gray-500">
                                    <th className="p-2 text-left">Cód.</th>
                                    <th className="p-2 text-left">Aluno(a)</th>
                                    {stage === 'final' ? <th className="p-2 text-center">Prova Final</th> : <><th className="p-2 text-center">Nota</th><th className="p-2 text-center">Rec.</th><th className="p-2 text-center">Média</th></>}
                                    <th className="p-2 text-left">Lançado por</th>
                                </tr>
                            </thead>
                            <tbody>
                                {students.map(s => {
                                    const st = stored(s.id);
                                    const e = edits[s.id] || {};
                                    const dirty = stage === 'final' ? e.pf !== undefined : (e.nota !== undefined || e.rec !== undefined);
                                    const g = gradeOf(s.id);
                                    const media = bimKey ? g?.bimesters?.[bimKey]?.media : undefined;
                                    return (
                                        <tr key={s.id} className={`border-b border-gray-100 ${dirty ? 'bg-yellow-50' : ''}`}>
                                            <td className="p-2 text-xs text-gray-400 font-mono">{s.code}</td>
                                            <td className="p-2 font-semibold text-gray-800">{s.name}</td>
                                            {stage === 'final' ? (
                                                <td className="p-2 text-center"><input className={inputCls} inputMode="decimal" value={e.pf ?? fmt(st.pf)} onChange={ev => setEdit(s.id, { pf: ev.target.value })} /></td>
                                            ) : (
                                                <>
                                                    <td className="p-2 text-center"><input className={inputCls} inputMode="decimal" value={e.nota ?? fmt(st.nota)} onChange={ev => setEdit(s.id, { nota: ev.target.value })} /></td>
                                                    <td className="p-2 text-center"><input className={inputCls} inputMode="decimal" value={e.rec ?? fmt(st.rec)} onChange={ev => setEdit(s.id, { rec: ev.target.value })} /></td>
                                                    <td className="p-2 text-center font-bold text-gray-600">{media !== undefined && media >= 0 ? fmt(media) : '-'}</td>
                                                </>
                                            )}
                                            <td className="p-2 text-[11px] text-gray-500">{origin(s.id) || '-'}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-4">
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Motivo da alteração {pendingChanges.some((c: any) => c.oldValue !== null) && <span className="text-red-600">(obrigatório)</span>}</label>
                        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: Nota lançada errada pelo(a) professor(a), solicitada correção" className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-950 outline-none" />
                        {pendingChanges.some((c: any) => c.oldValue !== null) && (
                            <p className="mt-2 text-xs text-amber-700 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Você está alterando notas já lançadas. A alteração ficará registrada no histórico com o seu nome.</p>
                        )}
                    </div>

                    <button onClick={handleSave} disabled={saving || pendingChanges.length === 0} className="mt-4 w-full flex items-center justify-center gap-2 p-3 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-50">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Salvar {pendingChanges.length > 0 ? `(${pendingChanges.length} alteração${pendingChanges.length > 1 ? 'ões' : ''})` : ''}
                    </button>

                    {history && (
                        <div className="mt-6">
                            <h4 className="text-sm font-bold text-gray-800 mb-2">Histórico de alterações de notas</h4>
                            {history.length === 0 ? (
                                <p className="text-xs text-gray-500">Nenhuma alteração registrada para esta disciplina.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs">
                                        <thead><tr className="bg-gray-50 text-gray-500 uppercase"><th className="p-2 text-left">Data</th><th className="p-2 text-left">Aluno(a)</th><th className="p-2 text-left">Campo</th><th className="p-2 text-center">De</th><th className="p-2 text-center">Para</th><th className="p-2 text-left">Responsável</th><th className="p-2 text-left">Motivo</th></tr></thead>
                                        <tbody>
                                            {history.map(h => (
                                                <tr key={h.id} className="border-b border-gray-100">
                                                    <td className="p-2 whitespace-nowrap">{new Date(h.timestamp).toLocaleString('pt-BR')}</td>
                                                    <td className="p-2">{h.studentName}</td>
                                                    <td className="p-2">{fieldLabel(h)}</td>
                                                    <td className="p-2 text-center">{h.oldValue === null ? '-' : fmt(h.oldValue)}</td>
                                                    <td className="p-2 text-center font-bold">{h.newValue === null ? '-' : fmt(h.newValue)}</td>
                                                    <td className="p-2">{h.actorRole === 'teacher' ? `Prof(a). ${h.actorName || ''}` : `Coord. ${h.actorName || h.coordinatorName || ''}`}</td>
                                                    <td className="p-2 text-gray-500">{h.reason || '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

interface QuickEditProps {
    student: Student;
    grade: GradeEntry;
    coordinator: UnitContact;
    academicSubjects: AcademicSubject[];
    academicSettings?: any;
    onClose: () => void;
    onSaved: (updatedGrade: GradeEntry) => void;
    onCreateNotification?: (title: string, message: string, studentId?: string, teacherId?: string, coordinatorId?: string) => Promise<void>;
}

export const CoordinatorQuickGradeEditModal: React.FC<QuickEditProps> = ({
    student, grade, coordinator, academicSubjects, academicSettings, onClose, onSaved, onCreateNotification
}) => {
    const [bims, setBims] = useState<Record<1 | 2 | 3 | 4, { nota: string; rec: string }>>({
        1: { nota: fmt(grade.bimesters?.bimester1?.nota), rec: fmt(grade.bimesters?.bimester1?.recuperacao) },
        2: { nota: fmt(grade.bimesters?.bimester2?.nota), rec: fmt(grade.bimesters?.bimester2?.recuperacao) },
        3: { nota: fmt(grade.bimesters?.bimester3?.nota), rec: fmt(grade.bimesters?.bimester3?.recuperacao) },
        4: { nota: fmt(grade.bimesters?.bimester4?.nota), rec: fmt(grade.bimesters?.bimester4?.recuperacao) },
    });
    const [pf, setPf] = useState<string>(fmt(grade.recuperacaoFinal));
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    const subjectLabel = getSubjectLabel(grade.subject, academicSubjects);
    const isYearFinished = useMemo(() => {
        const b4 = academicSettings?.bimesters?.find((b: any) => b.number === 4);
        return b4 ? new Date().toLocaleDateString('en-CA') > b4.endDate : false;
    }, [academicSettings]);

    const handleSaveAndApprove = async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            alert('Sem conexão com a internet! A nota NÃO foi salva. Conecte-se e tente novamente.');
            return;
        }
        const changes: { bimester: number | null; field: 'nota' | 'recuperacao' | 'recuperacaoFinal'; oldValue: number | null; newValue: number | null; fieldKey: string }[] = [];
        const nextBimesters: any = {};

        for (const n of [1, 2, 3, 4] as const) {
            const key = `bimester${n}` as keyof GradeEntry['bimesters'];
            const cur: BimesterData = grade.bimesters?.[key] || EMPTY_BIM();
            const newN = parseVal(bims[n].nota);
            const newR = parseVal(bims[n].rec);
            if (newN === 'invalid' || newR === 'invalid') {
                alert('Existem notas inválidas. Use valores entre 0 e 10.');
                return;
            }
            const oldN = cur.nota ?? null;
            const oldR = cur.recuperacao ?? null;
            if (newN !== oldN) changes.push({ bimester: n, field: 'nota', oldValue: oldN, newValue: newN, fieldKey: `bimester${n}` });
            if (newR !== oldR) changes.push({ bimester: n, field: 'recuperacao', oldValue: oldR, newValue: newR, fieldKey: `bimester${n}_rec` });

            nextBimesters[key] = calculateBimesterMedia({
                ...cur,
                nota: newN,
                recuperacao: newR,
                faltas: cur.faltas ?? 0,
                media: 0,
                isApproved: true,
                isNotaApproved: true,
                isRecuperacaoApproved: true,
            });
        }

        const newPF = parseVal(pf);
        if (newPF === 'invalid') { alert('Nota da Prova Final inválida. Use valores entre 0 e 10.'); return; }
        const oldPF = grade.recuperacaoFinal ?? null;
        if (newPF !== oldPF) changes.push({ bimester: null, field: 'recuperacaoFinal', oldValue: oldPF, newValue: newPF, fieldKey: 'recuperacaoFinal' });

        if (changes.length > 0 && !reason.trim()) {
            alert('Informe o motivo da alteração.');
            return;
        }

        setSaving(true);
        try {
            const now = new Date().toISOString();
            const coordEdits: Record<string, any> = { ...(grade.coordinatorEdits || {}) };
            changes.forEach(c => {
                coordEdits[c.fieldKey] = { coordinatorId: coordinator.id, coordinatorName: coordinator.name, at: now };
            });

            const finalData = calculateFinalData(nextBimesters, newPF, isYearFinished);
            const gradeToSave: GradeEntry = JSON.parse(JSON.stringify({
                ...grade,
                bimesters: nextBimesters,
                recuperacaoFinal: newPF,
                recuperacaoFinalApproved: true,
                ...finalData,
                ...(Object.keys(coordEdits).length > 0 ? { coordinatorEdits: coordEdits } : {}),
                lastUpdated: now,
            }));

            const batch = db.batch();
            batch.set(db.collection('grades').doc(grade.id), gradeToSave);
            changes.forEach(c => {
                batch.set(db.collection('grade_history').doc(), {
                    gradeId: grade.id,
                    studentId: student.id,
                    studentName: student.name,
                    unit: student.unit,
                    gradeLevel: student.gradeLevel,
                    schoolClass: student.schoolClass,
                    subject: grade.subject,
                    bimester: c.bimester,
                    field: c.field,
                    oldValue: c.oldValue,
                    newValue: c.newValue,
                    action: c.oldValue === null ? 'create' : 'update',
                    reason: reason.trim() || null,
                    coordinatorId: coordinator.id,
                    coordinatorName: coordinator.name,
                    actorRole: 'coordinator',
                    actorId: coordinator.id,
                    actorName: coordinator.name,
                    previousTeacherId: grade.teacherId || null,
                    timestamp: now,
                });
            });
            await batch.commit();

            if (onCreateNotification) {
                try {
                    await onCreateNotification('Nota Aprovada', `Sua nota de ${subjectLabel} foi revisada e aprovada pela coordenação.`, student.id, undefined);
                    if (grade.teacherId) {
                        const msg = changes.length > 0
                            ? `${coordinator.name} corrigiu e aprovou a nota de ${subjectLabel} de ${student.name}.`
                            : `Sua nota de ${subjectLabel} para ${student.name} foi aprovada pela coordenação.`;
                        await onCreateNotification(changes.length > 0 ? 'Nota corrigida pela coordenação' : 'Nota Aprovada', msg, undefined, grade.teacherId);
                    }
                } catch (e) { console.error('Erro ao notificar:', e); }
            }

            onSaved(gradeToSave);
            alert(changes.length > 0 ? 'Nota corrigida e aprovada com sucesso!' : 'Nota aprovada com sucesso!');
        } catch (e: any) {
            console.error(e);
            alert('Erro ao salvar: ' + (e?.message || 'erro desconhecido'));
        } finally {
            setSaving(false);
        }
    };

    const inp = 'w-full p-1.5 text-center border border-gray-300 rounded-lg text-sm font-bold focus:ring-2 focus:ring-blue-950 outline-none';

    return (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3 mb-4">
                    <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Corrigir e Aprovar Nota</span>
                        <h3 className="text-base font-bold text-gray-900">{student.name}</h3>
                        <p className="text-xs text-gray-500">{subjectLabel} • {student.gradeLevel} {student.schoolClass}</p>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg"><X className="w-5 h-5" /></button>
                </div>

                <div className="space-y-2.5">
                    {([1, 2, 3, 4] as const).map(n => {
                        const bd = grade.bimesters?.[`bimester${n}` as keyof GradeEntry['bimesters']];
                        const isPendN = bd?.isNotaApproved === false || (bd?.isNotaApproved === undefined && bd?.isApproved === false && bd?.nota !== null);
                        const isPendR = bd?.isRecuperacaoApproved === false || (bd?.isRecuperacaoApproved === undefined && bd?.isApproved === false && bd?.recuperacao !== null);
                        return (
                            <div key={n} className={`grid grid-cols-3 gap-2 items-center p-2 rounded-lg border ${(isPendN || isPendR) ? 'bg-amber-50/70 border-amber-200' : 'bg-gray-50/60 border-gray-100'}`}>
                                <div className="text-xs font-bold text-gray-700">
                                    {n}º Bimestre
                                    {(isPendN || isPendR) && <span className="block text-[10px] text-amber-700 font-semibold">Pendente</span>}
                                </div>
                                <div>
                                    <label className="block text-[10px] uppercase text-gray-500 mb-0.5 text-center">Nota</label>
                                    <input className={inp} inputMode="decimal" value={bims[n].nota} onChange={e => setBims(p => ({ ...p, [n]: { ...p[n], nota: e.target.value } }))} />
                                </div>
                                <div>
                                    <label className="block text-[10px] uppercase text-gray-500 mb-0.5 text-center">Rec.</label>
                                    <input className={inp} inputMode="decimal" value={bims[n].rec} onChange={e => setBims(p => ({ ...p, [n]: { ...p[n], rec: e.target.value } }))} />
                                </div>
                            </div>
                        );
                    })}

                    <div className={`grid grid-cols-3 gap-2 items-center p-2 rounded-lg border ${grade.recuperacaoFinalApproved === false ? 'bg-amber-50/70 border-amber-200' : 'bg-gray-50/60 border-gray-100'}`}>
                        <div className="text-xs font-bold text-gray-700">
                            Prova Final
                            {grade.recuperacaoFinalApproved === false && <span className="block text-[10px] text-amber-700 font-semibold">Pendente</span>}
                        </div>
                        <div className="col-span-2">
                            <input className={inp} inputMode="decimal" placeholder="-" value={pf} onChange={e => setPf(e.target.value)} />
                        </div>
                    </div>
                </div>

                <div className="mt-4">
                    <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">Motivo da alteração <span className="text-red-600">(obrigatório se alterar)</span></label>
                    <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: Nota lançada errada pelo(a) professor(a)" className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-950 outline-none" />
                </div>

                <div className="mt-5 flex gap-2 justify-end">
                    <button onClick={onClose} disabled={saving} className="px-4 py-2 text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl">Cancelar</button>
                    <button onClick={handleSaveAndApprove} disabled={saving} className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-green-700 hover:bg-green-800 rounded-xl disabled:opacity-50">
                        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Corrigir e Aprovar
                    </button>
                </div>
            </div>
        </div>
    );
};
