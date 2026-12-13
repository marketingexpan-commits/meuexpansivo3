import { CURRICULUM_MATRIX, ACADEMIC_GRADES, SCHOOL_SHIFTS } from './academicDefaults';
// ... (imports remain same)

// ... (code until line 249)


import { normalizeClass, parseGradeLevel, getBimesterFromDate, getCurrentSchoolYear, getDynamicBimester, getSubjectDurationForDay, doesEventApplyToStudent, isYearMatch } from './academicUtils';
import type { Student, GradeEntry, AttendanceRecord, AcademicSubject, SchoolUnitDetail, AcademicSettings, CalendarEvent, CurriculumMatrix } from '../types';
import { AttendanceStatus } from '../types';
import { calculateGeneralFrequency as calculateUnifiedFrequency, calculateTaughtClasses, calculateAttendancePercentage } from './frequency';
import { getSubjectLabel } from './subjectUtils';

// Same lookup as the student app (app-aluno/src/constants.ts) so subjects and order match its report card
const getCurriculumSubjects = (
    gradeLevel: string,
    stockSubjects?: AcademicSubject[],
    matrices?: CurriculumMatrix[],
    unit?: string,
    shift?: string,
    gradeNameLegacy?: string
): string[] => {
    if (matrices && unit && shift) {
        const gradeEntry = Object.values(ACADEMIC_GRADES).find(g =>
            gradeLevel === g.label ||
            gradeLevel.includes(g.label) ||
            (g.label.includes('Ano') && gradeLevel.includes(g.label))
        );
        const targetGradeId = gradeEntry ? gradeEntry.id : '';
        const currentYear = new Date().getFullYear().toString();

        const matchingMatrix = matrices.find(m => {
            const unitMatch = m.unit === unit || (m.unit as string) === 'all';
            const shiftMatch = m.shift === shift || (m.shift as string) === 'all';
            const gradeMatch = (gradeLevel && m.gradeId) ?
                (m.gradeId === targetGradeId || m.gradeId === gradeLevel || gradeLevel.includes(m.gradeId) || m.gradeId.includes(gradeLevel)) :
                false;
            const yearMatch = m.id.includes(currentYear) || m.id.includes('2026');
            return unitMatch && shiftMatch && gradeMatch && yearMatch;
        });

        if (matchingMatrix) {
            return [...matchingMatrix.subjects]
                .sort((a, b) => (a.order || 0) - (b.order || 0))
                .map(s => s.id);
        }
    }

    if (stockSubjects && stockSubjects.length > 0) {
        const searchName = gradeNameLegacy || gradeLevel;
        const heuristicSubjects = stockSubjects.filter(s => {
            if (!s.isActive) return false;
            if (s.weeklyHours) {
                return Object.keys(s.weeklyHours).some(k =>
                    searchName.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(searchName.toLowerCase())
                );
            }
            return false;
        });
        if (heuristicSubjects.length > 0) {
            return heuristicSubjects.sort((a, b) => (a.order || 0) - (b.order || 0)).map(s => s.id);
        }
        return stockSubjects.filter(s => s.isActive !== false).map(s => s.id);
    }
    return [];
};

// Helper to calculate frequency per subject/bimester
const calculateSubjectFrequency = (
    subject: string,
    student: Student,
    attendanceRecords: AttendanceRecord[],
    bimester: number,
    currentYear: string,
    academicSubjects?: AcademicSubject[],
    settings?: AcademicSettings | null,
    calendarEvents?: CalendarEvent[],
    classSchedules?: any[],
    matrices?: CurriculumMatrix[]
): { percent: string, absences: number } => {
    // 1. Calculate absences weighted by duration if schedules exist
    const absencesHours = attendanceRecords.reduce((acc, record) => {
        const rYear = parseInt(record.date.split('-')[0], 10);
        const b = settings ? getDynamicBimester(record.date, settings) : getBimesterFromDate(record.date);

        if (isYearMatch(rYear, currentYear) &&
            record.discipline === subject &&
            b === bimester &&
            record.studentStatus &&
            record.studentStatus[student.id] === AttendanceStatus.ABSENT) {

            const individualCount = record.studentAbsenceCount?.[student.id];
            const weight = individualCount !== undefined ? individualCount : (record.lessonCount || 1);

            if (classSchedules && classSchedules.length > 0) {
                return acc + getSubjectDurationForDay(record.date, subject, classSchedules, weight, student.gradeLevel, student.schoolClass, calendarEvents, student.unit);
            }
            return acc + weight;
        }
        return acc;
    }, 0);

    // 2. Count raw absence sessions for the "F" column (always integer)
    const absencesCount = attendanceRecords.reduce((acc, record) => {
        const rYear = parseInt(record.date.split('-')[0], 10);
        const b = settings ? getDynamicBimester(record.date, settings) : getBimesterFromDate(record.date);
        if (isYearMatch(rYear, currentYear) &&
            record.discipline === subject &&
            b === bimester &&
            record.studentStatus &&
            record.studentStatus[student.id] === AttendanceStatus.ABSENT) {
            const individualCount = record.studentAbsenceCount?.[student.id];
            return acc + (individualCount !== undefined ? individualCount : (record.lessonCount || 1));
        }
        return acc;
    }, 0);

    if (absencesCount === 0 && absencesHours === 0) {
        // Even if no absences, we still want to calculate frequency based on taught classes
    }

    const result = calculateAttendancePercentage(
        subject,
        absencesHours,
        student.gradeLevel,
        bimester,
        academicSubjects,
        settings,
        calendarEvents,
        student.unit,
        classSchedules,
        student.schoolClass,
        student.shift,
        matrices
    );

    return {
        percent: result ? `${Math.round(result.percent)}%` : '-',
        absences: Math.round(absencesCount)
    };
};

const generateBulletinHtml = (
    student: Student,
    currentGrades: GradeEntry[],
    attendanceRecords: AttendanceRecord[],
    unitDetail: SchoolUnitDetail,
    pageBreak: boolean = false,
    academicSubjects?: AcademicSubject[],
    settings?: AcademicSettings | null,
    calendarEvents?: CalendarEvent[],
    classSchedules?: any[],
    matrices?: CurriculumMatrix[]
) => {
    const unitInfo = unitDetail;
    const currentDate = new Date().toLocaleDateString('pt-BR');
    const currentYear = getCurrentSchoolYear();
    const today = new Date().toLocaleDateString('en-CA');

    // DEBUG: Verificar se matrizes estão chegando



    // Helper to format grade
    const fG = (n: number | null | undefined) => {
        if (n === null || n === undefined || n === -1) return '-';
        return n.toFixed(1).replace('.', ',');
    };

    const calculateGeneralFrequencyResult = () => {
        return calculateUnifiedFrequency(
            currentGrades,
            attendanceRecords,
            student.id,
            student.gradeLevel,
            academicSubjects,
            settings,
            calendarEvents,
            student.unit,
            classSchedules,
            student.schoolClass,
            student.shift,
            matrices
        );
    };

    const renderCurrentGradesRows = () => {
        currentGrades = currentGrades || [];

        // Same rule as the student app: matrix subjects + subjects of the class schedule,
        // then restricted to the schedule (when one exists) and never showing Intervalo.
        const matrixSubjects = [...getCurriculumSubjects(student.gradeLevel, academicSubjects, matrices, student.unit, student.shift, student.gradeLevel)];
        const validSubjects = new Set<string>();
        let hasScheduleForClass = false;
        const sGrade = parseGradeLevel(student.gradeLevel).grade;
        const sClass = normalizeClass(student.schoolClass);
        (classSchedules || []).forEach((sch: any) => {
            if (parseGradeLevel(sch.grade).grade === sGrade && normalizeClass(sch.class) === sClass && sch.items && sch.items.length > 0) {
                hasScheduleForClass = true;
                sch.items.forEach((item: any) => {
                    if (!item.subject) return;
                    const subObj = academicSubjects?.find(s => s.id === item.subject || s.name === item.subject);
                    const subjectId = subObj ? subObj.id : item.subject;
                    validSubjects.add(subjectId);
                    if (!matrixSubjects.includes(subjectId)) matrixSubjects.push(subjectId);
                });
            }
        });
        const visibleSubjects = matrixSubjects.filter((subjectId: string) => {
            const subjectObj = academicSubjects?.find(s => s.id === subjectId);
            const name = (subjectObj ? subjectObj.name : subjectId).toLowerCase();
            if (name.includes('intervalo') || name.includes('break')) return false;
            return hasScheduleForClass ? validSubjects.has(subjectId) : true;
        });

        // Filter and Sort grades based on Matrix Order
        const sortedGrades = visibleSubjects.map((subjectId: string) => {
            const grade = currentGrades.find(g => g.subject === subjectId);
            return grade || {
                id: `virtual_${subjectId}`,
                studentId: student.id,
                subject: subjectId,
                bimesters: {
                    bimester1: { nota: null, recuperacao: null, media: 0, faltas: 0 },
                    bimester2: { nota: null, recuperacao: null, media: 0, faltas: 0 },
                    bimester3: { nota: null, recuperacao: null, media: 0, faltas: 0 },
                    bimester4: { nota: null, recuperacao: null, media: 0, faltas: 0 },
                },
                mediaAnual: 0, mediaFinal: 0, situacaoFinal: 'Cursando', lastUpdated: new Date().toISOString()
            } as GradeEntry;
        });

        if (sortedGrades.length === 0) {
            return `<tr><td colspan="30" style="text-align: center; font-style: italic; color: #666; padding: 20px;">Nenhuma disciplina encontrada na matriz curricular.</td></tr>`;
        }

        return sortedGrades.map((g: GradeEntry) => {
            const getBimesterAbsences = (bim: number) => {
                return attendanceRecords.reduce((acc, record) => {
                    const rYear = parseInt(record.date.split('-')[0], 10);
                    if (isYearMatch(rYear, currentYear) &&
                        record.discipline === g.subject &&
                        (settings ? getDynamicBimester(record.date, settings) : getBimesterFromDate(record.date)) === bim &&
                        record.studentStatus &&
                        record.studentStatus[g.studentId] === AttendanceStatus.ABSENT) {

                        const individualCount = record.studentAbsenceCount?.[g.studentId];
                        const weight = individualCount !== undefined ? individualCount : (record.lessonCount || 1);

                        if (classSchedules && classSchedules.length > 0) {
                            return acc + getSubjectDurationForDay(record.date, g.subject, classSchedules, weight, student.gradeLevel, student.schoolClass, calendarEvents, student.unit);
                        }
                        return acc + weight;
                    }
                    return acc;
                }, 0);
            };

            const getBimesterAbsenceCount = (bim: number) => {
                return attendanceRecords.reduce((acc, record) => {
                    const rYear = parseInt(record.date.split('-')[0], 10);
                    if (isYearMatch(rYear, currentYear) &&
                        record.discipline === g.subject &&
                        (settings ? getDynamicBimester(record.date, settings) : getBimesterFromDate(record.date)) === bim &&
                        record.studentStatus &&
                        record.studentStatus[g.studentId] === AttendanceStatus.ABSENT) {
                        const individualCount = record.studentAbsenceCount?.[g.studentId];
                        return acc + (individualCount !== undefined ? individualCount : (record.lessonCount || 1));
                    }
                    return acc;
                }, 0);
            };

            const getBimesterTaught = (bim: number) => {
                const bimConfig = settings?.bimesters?.find(b => b.number === bim);
                if (!bimConfig) return 0;

                const { taught } = calculateTaughtClasses(
                    g.subject,
                    student.gradeLevel,
                    bimConfig.startDate,
                    (today < bimConfig.endDate ? today : bimConfig.endDate),
                    student.unit,
                    academicSubjects,
                    classSchedules,
                    calendarEvents,
                    student.schoolClass,
                    student.shift,
                    matrices
                );
                return taught;
            };

            const absencesB1 = getBimesterAbsenceCount(1);
            const absencesB2 = getBimesterAbsenceCount(2);
            const absencesB3 = getBimesterAbsenceCount(3);
            const absencesB4 = getBimesterAbsenceCount(4);

            const weightB1 = getBimesterAbsences(1);
            const weightB2 = getBimesterAbsences(2);
            const weightB3 = getBimesterAbsences(3);
            const weightB4 = getBimesterAbsences(4);

            const minB1 = getBimesterTaught(1);
            const minB2 = getBimesterTaught(2);
            const minB3 = getBimesterTaught(3);
            const minB4 = getBimesterTaught(4);

            // Helper to format workload with comma and 1 decimal
            const fW = (h: number | string) => {
                if (typeof h === 'string') return h;
                if (h === 0) return '-';
                const rounded = Math.round(h * 10) / 10;
                return `${rounded.toString().replace('.', ',')}h`;
            };

            const totalAbsenceHours = weightB1 + weightB2 + weightB3 + weightB4;
            const totalTaughtHours = minB1 + minB2 + minB3 + minB4;

            const totalFrequency = totalTaughtHours > 0
                ? `${Math.round(((totalTaughtHours - totalAbsenceHours) / totalTaughtHours) * 100)}%`
                : '-';

            const bfreq1 = calculateSubjectFrequency(g.subject, student, attendanceRecords, 1, currentYear, academicSubjects, settings, calendarEvents, classSchedules, matrices);
            const bfreq2 = calculateSubjectFrequency(g.subject, student, attendanceRecords, 2, currentYear, academicSubjects, settings, calendarEvents, classSchedules, matrices);
            const bfreq3 = calculateSubjectFrequency(g.subject, student, attendanceRecords, 3, currentYear, academicSubjects, settings, calendarEvents, classSchedules, matrices);
            const bfreq4 = calculateSubjectFrequency(g.subject, student, attendanceRecords, 4, currentYear, academicSubjects, settings, calendarEvents, classSchedules, matrices);

            // C.H. Prevista Anual
            let weeklyClasses = 0;

            // 1. Matrix lookup (Primary)
            if (matrices) {
                // Resolve Grade ID from Label (Robust Match)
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
                    const ms = matchingMatrix.subjects.find(s => s.id === g.subject);
                    if (ms) weeklyClasses = ms.weeklyHours;
                }
            }

            // 2. Fallback to academicSubjects
            if (weeklyClasses === 0 && academicSubjects && academicSubjects.length > 0) {
                const dynamicSubject = academicSubjects.find(s => s.id === g.subject);
                if (dynamicSubject && dynamicSubject.weeklyHours) {
                    const gradeKey = Object.keys(dynamicSubject.weeklyHours).find(key => student.gradeLevel.includes(key));
                    if (gradeKey) weeklyClasses = dynamicSubject.weeklyHours[gradeKey];
                }
            }

            // 3. Fallback to Legacy Matrix
            if (weeklyClasses === 0) {
                let levelKey = '';
                if (student.gradeLevel.includes('Fundamental I')) levelKey = 'Fundamental I';
                else if (student.gradeLevel.includes('Fundamental II')) levelKey = 'Fundamental II';
                else if (student.gradeLevel.includes('Ensino Médio') || student.gradeLevel.includes('Ens. Médio') || student.gradeLevel.includes('Médio') || student.gradeLevel.includes('Série')) levelKey = 'Ensino Médio';

                if (levelKey && CURRICULUM_MATRIX[levelKey]) {
                    weeklyClasses = CURRICULUM_MATRIX[levelKey][g.subject] || 0;
                }
            }

            const fM = (b: any) => (b && (b.nota !== null && b.nota !== undefined || b.recuperacao !== null && b.recuperacao !== undefined)) ? fG(b.media) : '-';
            const hasAnyScore = Object.values(g.bimesters).some((b: any) => b && ((b.nota !== null && b.nota !== undefined) || (b.recuperacao !== null && b.recuperacao !== undefined)));
            const totalCH = weeklyClasses > 0 ? (weeklyClasses * 40) : '-';

            return `
            <tr>
                <td class="subject-col">
                    <strong>${getSubjectLabel(g.subject, academicSubjects)}</strong>
                </td>
                <td style="font-size: 8px;">${totalCH}${totalCH !== '-' ? 'h' : ''}</td>
                <td style="font-size: 8px; background: #fafafa;">${fW(totalTaughtHours)}</td>
                
                <!-- 1B -->
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester1.nota)}</td>
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester1.recuperacao)}</td>
                <td style="background: #fdfdfd; width: 25px;">${fM(g.bimesters.bimester1)}</td>
                <td style="color: #666; width: 25px;">${absencesB1}</td>
                <td style="font-size: 9px; font-weight: bold; width: 35px;">${bfreq1.percent}</td>
                <td style="font-size: 8px; color: #94a3b8; width: 25px;">${fW(minB1)}</td>
                
                <!-- 2B -->
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester2.nota)}</td>
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester2.recuperacao)}</td>
                <td style="background: #fdfdfd; width: 25px;">${fM(g.bimesters.bimester2)}</td>
                <td style="color: #666; width: 25px;">${absencesB2}</td>
                <td style="font-size: 9px; font-weight: bold; width: 35px;">${bfreq2.percent}</td>
                <td style="font-size: 8px; color: #94a3b8; width: 25px;">${fW(minB2)}</td>

                <!-- 3B -->
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester3.nota)}</td>
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester3.recuperacao)}</td>
                <td style="background: #fdfdfd; width: 25px;">${fM(g.bimesters.bimester3)}</td>
                <td style="color: #666; width: 25px;">${absencesB3}</td>
                <td style="font-size: 9px; font-weight: bold; width: 35px;">${bfreq3.percent}</td>
                <td style="font-size: 8px; color: #94a3b8; width: 25px;">${fW(minB3)}</td>

                <!-- 4B -->
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester4.nota)}</td>
                <td style="color: #666; font-size: 9px; width: 25px;">${fG(g.bimesters.bimester4.recuperacao)}</td>
                <td style="background: #fdfdfd; width: 25px;">${fM(g.bimesters.bimester4)}</td>
                <td style="color: #666; width: 25px;">${absencesB4}</td>
                <td style="font-size: 9px; font-weight: bold; width: 35px;">${bfreq4.percent}</td>
                <td style="font-size: 8px; color: #94a3b8; width: 25px;">${fW(minB4)}</td>

                <td style="background: #f0f4f8; font-weight: bold; font-size: 9px;">${totalFrequency}</td>
                <td style="background: #fdfdfd; font-weight: bold; font-size: 9px; color: #1e3a8a;">${hasAnyScore ? fG(g.mediaAnual) : '-'}</td>
                <td style="background: #fdfdfd; font-weight: bold; font-size: 9px; color: #b91c1c;">${fG(g.recuperacaoFinal)}</td>
                <td style="font-weight: bold; background: #f5f5f5; color: #1e3a8a;">${hasAnyScore ? fG(g.mediaFinal) : '-'}</td>
                <td style="font-weight: bold; font-size: 9px;">${(g.mediaFinal === 0 || g.mediaFinal === null) && g.situacaoFinal === 'Recuperação' ? 'Cursando' : (g.situacaoFinal || 'Cursando')}</td>
            </tr>
            `;
        }).join('');
    };

    const renderRepositionDetails = () => {
        const repositions = (calendarEvents || []).filter(e =>
            (e.type === 'school_day' || e.type === 'substitution') &&
            e.substituteDayLabel &&
            doesEventApplyToStudent(e, student.unit, student.gradeLevel, student.schoolClass)
        );

        if (repositions.length === 0) return '';

        return `
            <div style="margin-top: 15px; padding: 8px; border: 1px dashed #purple; background: #faf5ff; border-radius: 8px;">
                <div style="font-weight: 800; color: #6b21a8; font-size: 9px; text-transform: uppercase; margin-bottom: 4px;">Informações de Reposição de Aulas:</div>
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; font-size: 8.5px;">
                    ${repositions.map(r => {
            const date = new Date(r.startDate + 'T00:00:00').toLocaleDateString('pt-BR');
            return `<div style="color: #7e22ce;">• ${r.title} (${date}): Grade de ${r.substituteDayLabel}</div>`;
        }).join('')}
                </div>
            </div>
        `;
    };

    return `
        <div class="page" style="${pageBreak ? 'page-break-after: always;' : ''}">
            <div class="header" style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1a426f; padding-bottom: 10px; margin-bottom: 15px;">
                <div style="display: flex; gap: 15px; align-items: center;">
                    <img src="${unitDetail.logoUrl || 'https://i.postimg.cc/Hs4CPVBM/Vagas-flyer-02.png'}" alt="Logo" class="logo" style="max-height: 60px; filter: grayscale(100%);">
                    <div class="school-info" style="text-align: left;">
                        <h2 style="margin:0; font-size: 16px; font-weight: 900; color: #1a426f; letter-spacing: -0.5px;">EXPANSIVO REDE DE ENSINO</h2>
                        ${unitInfo.professionalTitle ? `<p style="margin:0; font-size: 8px; font-weight: 700; color: #475569; text-transform: uppercase;">${unitInfo.professionalTitle}</p>` : ''}
                        <p style="margin:2px 0; font-weight: bold; text-transform: uppercase; color: #1e293b; font-size: 11px;">UNIDADE: ${unitInfo.fullName.replace('Expansivo - ', '').toUpperCase()}</p>
                        <p style="margin:2px 0; font-size: 9px; color: #334155; line-height: 1.2;">
                            ${unitInfo.address}${unitInfo.district ? ` - ${unitInfo.district}` : ''}, ${unitInfo.city || ''} - ${unitInfo.uf || ''}${unitInfo.cep ? ` - CEP: ${unitInfo.cep}` : ''}<br>
                            CNPJ: ${unitInfo.cnpj} | Tel: ${unitInfo.phone}${unitInfo.whatsapp ? ` | WhatsApp: ${unitInfo.whatsapp}` : ''}${unitInfo.email ? ` | E-mail: ${unitInfo.email}` : ''}
                        </p>
                        ${unitInfo.authorization ? `<p style="margin:2px 0; font-size: 8px; font-style: italic; color: #64748b;">${unitInfo.authorization}</p>` : ''}
                    </div>
                </div>
                <div style="text-align: right; color: #1a426f;">
                    <h2 style="margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase;">Boletim Escolar ${currentYear}.1</h2>
                    <p style="margin: 0; font-size: 10px; color: #64748b; font-weight: bold;">Emissão: ${currentDate}</p>
                </div>
            </div>

            <div class="section">
                <div class="section-title">Dados de Identificação</div>
                <div class="info-grid">
                    <div class="info-item"><span class="label">Aluno:</span> ${student.name}</div>
                    <div class="info-item"><span class="label">Código:</span> ${student.code}</div>
                    <div class="info-item"><span class="label">Série / Turma:</span> ${student.gradeLevel} - ${student.schoolClass}</div>
                    <div class="info-item"><span class="label">Turno:</span> ${SCHOOL_SHIFTS.find(s => s.value === student.shift)?.label || student.shift}</div>
                    <div class="info-item"><span class="label">Data de Nascimento:</span> ${student.data_nascimento ? new Date(student.data_nascimento).toLocaleDateString('pt-BR') : '-'}</div>
                    <div class="info-item"><span class="label">Responsável:</span> ${student.nome_responsavel || student.nome_mae || student.nome_pai || '-'}</div>
                </div>
            </div>

            <div class="section" style="page-break-inside: auto;">
                <div class="section-title">Componentes Curriculares e Rendimento (Ano Letivo: ${new Date().getFullYear()})</div>
                <table class="grades-table">
                    <thead>
                        <tr>
                            <th rowspan="2" class="subject-col">Disciplina</th>
                            <th rowspan="2" style="width: 25px;">CH</th>
                            <th rowspan="2" style="width: 30px; background: #fdfdfd;" title="Carga Horária Ministrada Anual">CH Min</th>
                            <th colspan="6">1º Bimestre</th>
                            <th colspan="6">2º Bimestre</th>
                            <th colspan="6">3º Bimestre</th>
                            <th colspan="6">4º Bimestre</th>
                            <th rowspan="2" style="width: 35px; background: #eef2f6;">Freq. Final</th>
                            <th rowspan="2" style="width: 25px;" title="Média Anual">MA</th>
                            <th rowspan="2" style="width: 25px;" title="Prova Final">PF</th>
                            <th rowspan="2" style="width: 35px;" title="Média Final">MF</th>
                            <th rowspan="2" style="width: 60px;">Resultado</th>
                        </tr>
                        <tr>
                            <th title="Nota" style="width: 20px;">N</th><th title="Recuperação" style="width: 20px;">R</th><th title="Média" style="width: 20px;">M</th><th title="Faltas" style="width: 15px;">F</th><th title="Frequência" style="width: 25px;">%</th><th title="CH Ministrada" style="width: 20px;">Min.</th>
                            <th title="Nota" style="width: 20px;">N</th><th title="Recuperação" style="width: 20px;">R</th><th title="Média" style="width: 20px;">M</th><th title="Faltas" style="width: 15px;">F</th><th title="Frequência" style="width: 25px;">%</th><th title="CH Ministrada" style="width: 20px;">Min.</th>
                            <th title="Nota" style="width: 20px;">N</th><th title="Recuperação" style="width: 20px;">R</th><th title="Média" style="width: 20px;">M</th><th title="Faltas" style="width: 15px;">F</th><th title="Frequência" style="width: 25px;">%</th><th title="CH Ministrada" style="width: 20px;">Min.</th>
                            <th title="Nota" style="width: 20px;">N</th><th title="Recuperação" style="width: 20px;">R</th><th title="Média" style="width: 20px;">M</th><th title="Faltas" style="width: 15px;">F</th><th title="Frequência" style="width: 25px;">%</th><th title="CH Ministrada" style="width: 20px;">Min.</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${renderCurrentGradesRows()}
                        <tr style="background: #f8f9fa; font-weight: bold;">
                            <td colspan="26" style="text-align: right; padding-right: 15px;">FREQUÊNCIA GERAL NO ANO LETIVO:</td>
                            <td colspan="4" style="text-align: center; font-size: 11px; color: #1a426f;">${calculateGeneralFrequencyResult()}</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div class="footer-notes">
                <div class="notes-title">Legenda e Observações:</div>
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
                    <div><strong>N:</strong> Nota do Bimestre</div>
                    <div><strong>R:</strong> Recuperação Bimestral</div>
                    <div><strong>M:</strong> Média do Bimestre</div>
                    <div><strong>F:</strong> Faltas Acumuladas</div>
                    <div><strong>%:</strong> Frequência Relativa</div>
                    <div><strong>MA:</strong> Média Anual</div>
                    <div><strong>PF:</strong> Prova Final</div>
                    <div><strong>MF:</strong> Média Final</div>
                    <div><strong>CH:</strong> Carga Horária Prevista</div>
                    <div><strong>CH Min:</strong> Carga Horária Ministrada</div>
                </div>
                
                <div style="margin-top: 10px; padding: 5px; background: #eff6ff; border: 1px solid #dbeafe; border-radius: 4px; color: #1e3a8a; font-size: 8px; line-height: 1.3;">
                    <strong>Sobre a frequência:</strong><br>
                    • A frequência é calculada somente com base nas aulas que já aconteceram até o momento.<br>
                    • Disciplinas entram no cálculo conforme começam a ter aulas registradas na grade horária.<br>
                    • O aluno é considerado presente automaticamente, except nos dias em que o professor registra falta.
                </div>
                
                ${renderRepositionDetails()}
                ${student.observacoes_gerais ? `<p style="margin-top: 10px; white-space: pre-wrap;"><strong>Observações:</strong> ${student.observacoes_gerais}</p>` : ''}
            </div>

            <div class="signature-section" style="display: flex; justify-content: center; margin-top: 30px;">
                <div class="signature-box" style="text-align: center; width: 260px; font-size: 11px;">
                    <div class="signature-line" style="border-top: 1px solid #000; margin-bottom: 5px;"></div>
                    Coordenação Pedagógica
                </div>
            </div>
        </div>
    `;
};

export const generateSchoolBulletin = (
    student: Student,
    currentGrades: GradeEntry[] = [],
    attendanceRecords: AttendanceRecord[] = [],
    unitDetail: SchoolUnitDetail,
    academicSubjects?: AcademicSubject[],
    settings?: AcademicSettings | null,
    calendarEvents?: CalendarEvent[],
    classSchedules?: any[],
    matrices?: CurriculumMatrix[]
) => {
    generateBatchSchoolBulletin([{ student, grades: currentGrades, attendance: attendanceRecords }], unitDetail, academicSubjects, settings, calendarEvents, classSchedules, matrices);
};

export const generateBatchSchoolBulletin = (
    data: { student: Student, grades: GradeEntry[], attendance: AttendanceRecord[] }[],
    unitDetail: SchoolUnitDetail,
    academicSubjects?: AcademicSubject[],
    settings?: AcademicSettings | null,
    calendarEvents?: CalendarEvent[],
    classSchedules?: any[],
    matrices?: CurriculumMatrix[],
    twoPerPage: boolean = false
) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        alert("Pop-up bloqueado! Por favor permita pop-ups para gerar o documento.");
        return;
    }

    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Boletim Escolar</title></head><body style="font-family:sans-serif;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;height:100vh;color:#1a426f;margin:0"><img src="${unitDetail.logoUrl || 'https://i.postimg.cc/Hs4CPVBM/Vagas-flyer-02.png'}" alt="Logo" style="max-height:110px;max-width:220px;object-fit:contain"><h2>Gerando boletins, aguarde...</h2></body></html>`);
    printWindow.document.close();

    setTimeout(() => {
    let pagesHtml: string;
    if (twoPerPage) {
        const items = data.map(item =>
            generateBulletinHtml(item.student, item.grades, item.attendance, unitDetail, false, academicSubjects, settings, calendarEvents, classSchedules, matrices)
        );
        const sheets: string[] = [];
        for (let i = 0; i < items.length; i += 2) {
            const top = `<div class="slot slot-top">${items[i]}</div>`;
            const bottom = items[i + 1] ? `<div class="slot slot-bottom">${items[i + 1]}</div>` : '<div class="slot slot-bottom"></div>';
            sheets.push(`<div class="sheet" style="${i + 2 < items.length ? 'page-break-after: always;' : ''}">${top}${bottom}</div>`);
        }
        pagesHtml = sheets.join('');
    } else {
        pagesHtml = data.map((item, index) =>
            generateBulletinHtml(item.student, item.grades, item.attendance, unitDetail, index < data.length - 1, academicSubjects, settings, calendarEvents, classSchedules, matrices)
        ).join('');
    }

    const content = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Boletim Escolar</title>
            <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700;800&display=swap" rel="stylesheet">
            <style>${twoPerPage ? getTwoPerPageStyle() : getBulletinStyle()}</style>
        </head>
        <body>
            ${pagesHtml}
            <script>
                window.onload = function() {
                    setTimeout(() => { window.print(); }, 300);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.open();
    printWindow.document.write(content);
    printWindow.document.close();
    }, 50);
};

const getTwoPerPageStyle = () => getBulletinStyle().replace('@page { size: A4 landscape; margin: 10mm; }', '@page { size: A4 portrait; margin: 8mm; }') + `
    .sheet { width: 194mm; height: 278mm; overflow: hidden; margin: 0 auto; background: white; display: flex; flex-direction: column; box-sizing: border-box; }
    .slot { height: 138.5mm; overflow: hidden; box-sizing: border-box; display: flex; justify-content: center; align-items: flex-start; }
    .slot-top { border-bottom: 1.5px dashed #64748b; }
    .slot .page { width: 277mm; box-sizing: border-box; padding: 5mm; margin: 0; box-shadow: none; border-radius: 0; zoom: 0.68; flex: none; }
    .slot .signature-section { margin-top: 20px !important; }
    @media print {
        body { background: none; }
        .slot .page { width: 277mm; }
        .sheet { height: 278mm; }
    }
`;

const getBulletinStyle = () => `
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: 'Inter', sans-serif; color: #1e293b; margin: 0; padding: 0; background: #f1f5f9; }
    .page { background: white; width: 277mm; padding: 10mm; margin: 10px auto; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); border-radius: 4px; }
    .section { margin-bottom: 12px; }
    .section-title { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; border-left: 4px solid #1a426f; padding-left: 8px; margin-bottom: 6px; background: #f8fafc; padding-block: 4px; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; font-size: 10px; }
    .label { font-weight: 700; color: #64748b; }
    .grades-table { width: 100%; border-collapse: collapse; font-size: 8.5px; table-layout: fixed; }
    .grades-table th, .grades-table td { border: 1px solid #e2e8f0; padding: 3px 1px; text-align: center; overflow: hidden; }
    .grades-table th { background: #f1f5f9; color: #475569; font-weight: 800; font-size: 7.5px; text-transform: uppercase; }
    .subject-col { text-align: left !important; padding-left: 5px !important; width: 140px; font-weight: 700; white-space: normal; word-break: break-word; line-height: 1.1; }
    .footer-notes { margin-top: 12px; font-size: 8.5px; color: #64748b; }
    .notes-title { font-weight: 800; color: #475569; margin-bottom: 3px; text-transform: uppercase; font-size: 9px; }
    @media print {
        body { background: none; }
        .page { margin: 0; box-shadow: none; width: 100%; }
        .no-print { display: none; }
    }
`;
