import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutDashboard, Users, FileCheck, LogOut, Archive, Menu, CheckCircle, XCircle, User, Camera, Settings, Calendar, Megaphone, Trash2, Plus, GraduationCap, UserPlus, TrendingUp, Search, FileText, RefreshCw, Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import SEO from "@/components/SEO";
import CitadelLoader from "@/components/CitadelLoader";
import CitadelHoldButton from "@/components/CitadelHoldButton";
import CitadelStatus, { InlineStatus, useActionStatus } from "@/components/CitadelStatus";
import logo from "/school-logo.png";

type ResultBatch = { id: string; term: string; session: string; class_level: string; subject: string; teacher_name: string; student_count: number; results: any[]; };

const PRIMARY_CLASS_ORDER = ["Pre-KG", "KG 1", "KG 2", "KG 3", "Pry 1", "Pry 2", "Pry 3", "Pry 4", "Pry 5"];

const isExcludedFromTotal = (subject: string, className: string) => {
  const isSec = className?.includes("JSS") || className?.includes("SS");
  if (isSec) return false;
  
  const s = (subject || '').toLowerCase();
  return s.includes('drawing') || 
         s.includes('writing') || 
         s.includes('handwriting') || 
         s.includes('yoruba') || 
         s.includes('christian') || 
         s.includes('islamic') || 
         s.includes('crs') || 
         s.includes('irs');
};

const HeadTeacherDashboard = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [headProfile, setHeadProfile] = useState<any>(null);
  const [stats, setStats] = useState({ students: 0, teachers: 0, pendingResults: 0 });
  const [classArmsMap, setClassArmsMap] = useState<Record<string, string[]>>({});
  const [studentList, setStudentList] = useState<any[]>([]);
  const [teacherList, setTeacherList] = useState<any[]>([]);
  const [pendingBatches, setPendingBatches] = useState<ResultBatch[]>([]);
  const [approvedBatches, setApprovedBatches] = useState<ResultBatch[]>([]);
  const [globalSettings, setGlobalSettings] = useState({ session: '2025/2026', term: '1st Term' });
  const [resumptionDate, setResumptionDate] = useState("");
  const [newResumptionDate, setNewResumptionDate] = useState("");
  const [newGlobalSession, setNewGlobalSession] = useState("");
  const [newGlobalTerm, setNewGlobalTerm] = useState("");
  const [updates, setUpdates] = useState<any[]>([]);
  const [newUpdate, setNewUpdate] = useState({ title: "", category: "Event", event_date: "" });
  const [selectedBatch, setSelectedBatch] = useState<ResultBatch | null>(null); 
  const [selectedApprovedBatch, setSelectedApprovedBatch] = useState<ResultBatch | null>(null); 
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("All");
  const [teacherSearch, setTeacherSearch] = useState("");

  // LOADING STATES (drive the CitadelLoader)
  const [pageLoading, setPageLoading] = useState(true);
  const [loadSteps, setLoadSteps] = useState<string[]>(["Signing you in"]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(true);
  
  const [pendingSearch, setPendingSearch] = useState("");
  const [approvedSearch, setApprovedSearch] = useState("");

  const [staffForm, setStaffForm] = useState({ name: '', role: 'Teacher', email: '', password: '', section: 'Primary' });
  const [staffBaseClass, setStaffBaseClass] = useState("");
  const [staffArm, setStaffArm] = useState("");
  const [studentForm, setStudentForm] = useState({ name: '', gender: '', admission_no: '', dob: '', parent_phone: '', parent_phone_2: '', password: '' });
  const [studentBaseClass, setStudentBaseClass] = useState("");
  const [studentArm, setStudentArm] = useState("");

  // PROMOTION (pick-and-promote with per-student arm)
  const [promoFromBase, setPromoFromBase] = useState("");
  const [promoFromArm, setPromoFromArm] = useState("");
  const [promoToBase, setPromoToBase] = useState("");
  const [selectedPromoIds, setSelectedPromoIds] = useState<string[]>([]);
  const [promoArmMap, setPromoArmMap] = useState<Record<string, string>>({});
  const [bulkArm, setBulkArm] = useState("");
  const [bulkTargetIds, setBulkTargetIds] = useState<string[]>([]);

  const [broadsheetData, setBroadsheetData] = useState<any[]>([]);
  const [broadsheetBaseClass, setBroadsheetBaseClass] = useState("");
  const [broadsheetArm, setBroadsheetArm] = useState("");
  const [broadsheetSubjects, setBroadsheetSubjects] = useState<string[]>([]);
  const [loadingBroadsheet, setLoadingBroadsheet] = useState(false);
  const [formTeacherName, setFormTeacherName] = useState("");
  const termStatus = useActionStatus();
  const resumeStatus = useActionStatus();
  const [promoProgress, setPromoProgress] = useState<{ label: string; state: 'pending' | 'running' | 'done' | 'failed' }[]>([]); 

  // INITIAL BOOT: each stage ticks off in the loader
  useEffect(() => {
    const id = localStorage.getItem('staffId');
    if (!id) { navigate('/'); return; }
    const boot = async () => {
      const step = (t: string) => setLoadSteps(p => [...p, t]);
      try {
        await fetchProfile(id);
        step('Loading classes, students & teachers');
        await Promise.all([fetchClasses(), fetchStats(), fetchStudents(), fetchTeachers()]);
        step('Loading term, news & settings');
        await Promise.all([fetchConfig(), fetchUpdates(), fetchSettings()]);
      } catch (err) { console.error(err); }
      finally { setPageLoading(false); }
    };
    boot();
  }, []);
  
  useEffect(() => { if (globalSettings.term) { fetchPendingResults(); fetchApprovedResults(); } }, [globalSettings]);

  const fetchClasses = async () => {
    const { data, error } = await supabase
      .from('classes')
      .select('name, base_class, arm, level_category')
      .eq('level_category', 'primary')
      .order('name', { ascending: true });

    if (error) {
      console.error(error);
      return;
    }

    const grouped: Record<string, string[]> = {};
    PRIMARY_CLASS_ORDER.forEach((base) => {
      grouped[base] = [];
    });

    (data || []).forEach((row) => {
      const base = (row.base_class || row.name || '').trim();
      if (!base) return;
      if (!grouped[base]) grouped[base] = [];
      if (row.arm && !grouped[base].includes(row.arm)) {
        grouped[base].push(row.arm);
      }
    });

    setClassArmsMap(grouped);
  };

  const fetchProfile = async (id: string) => { const { data } = await supabase.from('staff').select('*').eq('id', id).single(); if (data) setHeadProfile(data); };
  const fetchSettings = async () => { const { data } = await supabase.from('school_settings').select('*').single(); if (data) { setGlobalSettings({ session: data.current_session, term: data.current_term }); setNewGlobalSession(data.current_session); setNewGlobalTerm(data.current_term); } };
  
  const updateGlobalSettings = async () => { 
    if (!newGlobalSession || !newGlobalTerm) return toast.error("Please provide both session and term."); 
    setLoading(true); 

    try {
      termStatus.start();
      const { data: existingSettings } = await supabase.from('school_settings').select('id').limit(1).maybeSingle();

      if (existingSettings?.id) {
        const { error } = await supabase.from('school_settings')
          .update({ current_session: newGlobalSession, current_term: newGlobalTerm })
          .eq('id', existingSettings.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('school_settings')
          .insert([{ current_session: newGlobalSession, current_term: newGlobalTerm }]);
        if (error) throw error;
      }

      toast.success("Global Term & Session Updated!"); termStatus.succeed(); 
      setGlobalSettings({ session: newGlobalSession, term: newGlobalTerm }); 
    } catch (err: any) {
      toast.error("Failed to update settings: " + err.message); termStatus.fail();
    } finally {
      setLoading(false); 
    }
  };

  const fetchUpdates = async () => { const { data } = await supabase.from('school_updates').select('*').order('event_date', { ascending: true }); if (data) setUpdates(data); };

  const postUpdate = async () => {
    if (!newUpdate.title || !newUpdate.event_date) return toast.error("Please fill all fields");
    setLoading(true);
    try {
      const { error } = await supabase.from('school_updates').insert([newUpdate]);
      if (error) throw error;
      toast.success("Update Posted!");
      setNewUpdate({ title: "", category: "Event", event_date: "" });
      fetchUpdates();
    } catch (e: any) { console.error(e); toast.error(e.message); } finally { setLoading(false); }
  };

  const deleteUpdate = async (id: string) => {
    const { error } = await supabase.from('school_updates').delete().eq('id', id);
    if (error) { console.error(error); return toast.error(error.message); }
    toast.success("Update Removed"); fetchUpdates();
  };

  const fetchConfig = async () => { const { data } = await supabase.from('school_config').select('next_term_begins').limit(1).maybeSingle(); if (data) { setResumptionDate(data.next_term_begins); setNewResumptionDate(data.next_term_begins); } };

  const updateResumptionDate = async () => {
    if (!newResumptionDate) return;
    setLoading(true);
    try {
      resumeStatus.start();
      const r1 = await supabase.from('school_config').upsert({ section_type: 'Primary', next_term_begins: newResumptionDate }, { onConflict: 'section_type' });
      if (r1.error) throw r1.error;
      const r2 = await supabase.from('school_config').upsert({ section_type: 'Secondary', next_term_begins: newResumptionDate }, { onConflict: 'section_type' });
      if (r2.error) throw r2.error;
      toast.success("Resumption Date Updated for ALL Students!"); resumeStatus.succeed();
      setResumptionDate(newResumptionDate);
    } catch (e: any) { console.error(e); toast.error(e.message); resumeStatus.fail(); } finally { setLoading(false); }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files?.length || !headProfile) return;
    setUploading(true);
    try {
      const file = event.target.files[0];
      const filePath = `staff_${headProfile.id}_${Math.random()}.${file.name.split('.').pop()}`;
      const up = await supabase.storage.from('passports').upload(filePath, file);
      if (up.error) throw up.error;
      const { data: { publicUrl } } = supabase.storage.from('passports').getPublicUrl(filePath);
      const { error } = await supabase.from('staff').update({ passport_url: publicUrl }).eq('id', headProfile.id);
      if (error) throw error;
      setHeadProfile({ ...headProfile, passport_url: publicUrl });
      toast.success("Profile Photo Updated");
    } catch (e: any) { console.error(e); toast.error("Upload failed: " + e.message); } finally { setUploading(false); }
  };

  const calculateGradeAndRemarks = (totalScore: number, studentClass: string = '') => {
    const isSec = studentClass.includes("JSS") || studentClass.includes("SS");
    if (isSec) {
      if (totalScore >= 80) return { grade: 'A', remark: 'Excellent' };
      if (totalScore >= 70) return { grade: 'B', remark: 'Very Good' };
      if (totalScore >= 60) return { grade: 'C', remark: 'Good' };
      if (totalScore >= 50) return { grade: 'D', remark: 'Average' };
      if (totalScore >= 45) return { grade: 'E', remark: 'Pass' };
      return { grade: 'F', remark: 'Fail' };
    } else {
      if (totalScore >= 80) return { grade: 'A', remark: 'Excellent' };
      if (totalScore >= 70) return { grade: 'B', remark: 'V.Good' };
      if (totalScore >= 60) return { grade: 'C', remark: 'Good' };
      if (totalScore >= 50) return { grade: 'D', remark: 'Average' };
      if (totalScore >= 40) return { grade: 'E', remark: 'Fair' };
      return { grade: 'F', remark: 'Fail' };
    }
  };

  const fetchStats = async () => { const { count: sCount } = await supabase.from('students').select('*', { count: 'exact', head: true }).or('current_class.ilike.%Pry%,current_class.ilike.%KG%'); const { count: tCount } = await supabase.from('staff').select('*', { count: 'exact', head: true }).eq('role', 'Teacher').eq('section', 'Primary'); const { count: rCount } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('status', 'pending'); setStats({ students: sCount || 0, teachers: tCount || 0, pendingResults: rCount || 0 }); };
  const fetchStudents = async () => { const { data } = await supabase.from('students').select('*').or('current_class.ilike.%Pry%,current_class.ilike.%KG%').order('full_name', { ascending: true }); setStudentList(data || []); };
  const fetchTeachers = async () => { const { data } = await supabase.from('staff').select('*').eq('role', 'Teacher').eq('section', 'Primary').order('full_name', { ascending: true }); setTeacherList(data || []); };

  // RESULTS: fetch every row of a status (1000 at a time) and group into batches
  const fetchResultRows = async (status: 'pending' | 'approved') => {
    let all: any[] = [];
    let offset = 0;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await supabase.from('results').select('*').eq('status', status).order('id', { ascending: true }).range(offset, offset + 999);
      if (error) throw error;
      if (data && data.length > 0) { all = [...all, ...data]; offset += 1000; if (data.length < 1000) hasMore = false; } else { hasMore = false; }
    }
    return all;
  };

  const groupIntoBatches = (rows: any[]) => {
    const groups: { [key: string]: ResultBatch } = {};
    rows.forEach((row) => {
      const cls = (row.class_level || '').toLowerCase();
      if (!cls.includes('pry') && !cls.includes('kg') && !cls.includes('primary') && !cls.includes('basic') && !cls.includes('creche')) return;
      const key = `${row.term}-${row.session}-${row.class_level}-${row.subject}`;
      if (!groups[key]) groups[key] = { id: key, term: row.term || 'Unknown Term', session: row.session || 'Unknown Session', class_level: row.class_level, subject: row.subject || 'Unknown Subject', teacher_name: row.teacher_name || 'Unknown', student_count: 0, results: [] };
      groups[key].results.push(row);
      groups[key].student_count++;
    });
    return Object.values(groups);
  };

  const fetchPendingResults = async () => {
    setPendingLoading(true);
    try { setPendingBatches(groupIntoBatches(await fetchResultRows('pending'))); }
    catch (err) { console.error(err); }
    finally { setPendingLoading(false); }
  };

  const fetchApprovedResults = async () => {
    setApprovedLoading(true);
    try { setApprovedBatches(groupIntoBatches(await fetchResultRows('approved'))); }
    catch (err) { console.error(err); }
    finally { setApprovedLoading(false); }
  };

  const fetchBroadsheet = async () => {
    const targetClass = broadsheetArm ? `${broadsheetBaseClass} ${broadsheetArm}` : broadsheetBaseClass;
    if (!targetClass) return toast.error("Please select a class and arm first.");
    setLoadingBroadsheet(true);
    setBroadsheetData([]);
    try {
      const { data: formTeacher } = await supabase.from('staff').select('full_name').eq('assigned_class', targetClass).maybeSingle();
      setFormTeacherName(formTeacher?.full_name || 'Class Teacher');
      
      let allData: any[] = [];
      let offset = 0;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase.from('results')
          .select('*').eq('class_level', targetClass).eq('status', 'approved').eq('term', globalSettings.term).eq('session', globalSettings.session)
          .order('id', { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        if (data && data.length > 0) { allData = [...allData, ...data]; offset += 1000; if (data.length < 1000) hasMore = false; } 
        else { hasMore = false; }
      }

      const validData = allData.filter(r => !(r.ca1_score === 0 && r.ca2_score === 0 && r.exam_score === 0 && (r.class_quiz || 0) === 0 && (r.home_quiz || 0) === 0));

      if (validData.length === 0) {
        toast.info("No approved results found for this class in the current term.");
        return;
      }

      const studentsMap: any = {}; const subjectsSet = new Set<string>();
      validData.forEach(row => {
        subjectsSet.add(row.subject);
        if (!studentsMap[row.student_id]) studentsMap[row.student_id] = { id: row.student_id, name: row.student_name, total: 0, subjectCount: 0, scores: {} };
        
        const trueTotal = (Number(row.class_quiz) || 0) + (Number(row.home_quiz) || 0) + (Number(row.ca1_score) || 0) + (Number(row.ca2_score) || 0) + (Number(row.exam_score) || 0);

        studentsMap[row.student_id].scores[row.subject] = trueTotal;
        
        if (!isExcludedFromTotal(row.subject, targetClass)) {
          studentsMap[row.student_id].total += trueTotal;
          studentsMap[row.student_id].subjectCount += 1; 
        }
      });
      
      setBroadsheetSubjects(Array.from(subjectsSet));
      const processedData = Object.values(studentsMap).map((s: any) => ({ ...s, average: s.subjectCount > 0 ? Math.round(s.total / s.subjectCount) : 0 })).sort((a: any, b: any) => b.average - a.average);
      setBroadsheetData(processedData);
      toast.success("Broadsheet Generated!");
    } catch (e: any) {
      console.error(e);
      toast.error("Failed to load broadsheet: " + e.message);
    } finally {
      setLoadingBroadsheet(false);
    }
  };

  const downloadBroadsheet = () => {
    if (broadsheetData.length === 0) return;
    const targetClass = broadsheetArm ? `${broadsheetBaseClass} ${broadsheetArm}` : broadsheetBaseClass;
    const headers = ['Student Name', ...broadsheetSubjects, 'Total Score', 'Average (%)', 'Position'];
    let csvContent = headers.join(',') + '\n';
    broadsheetData.forEach((student, index) => {
      const row = [ `"${student.name}"`, ...broadsheetSubjects.map(sub => student.scores[sub] !== undefined ? student.scores[sub] : '-'), student.total, student.average, index + 1 ];
      csvContent += row.join(',') + '\n';
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${targetClass}_Broadsheet.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Download started!");
  };

  useEffect(() => { if (!staffForm.name) return; const parts = staffForm.name.replace(/^(Mr\.|Mrs\.|Miss\.|Mr|Mrs|Miss)\s+/i, "").trim().split(" "); if (parts.length >= 2) setStaffForm(prev => ({ ...prev, email: `${parts[0][0].toLowerCase()}${parts[parts.length - 1].toLowerCase()}@citadelschool.edu.ng` })); }, [staffForm.name]);
  const generateStaffPin = () => setStaffForm(prev => ({ ...prev, password: Math.floor(1000 + Math.random() * 9000).toString() }));
  const generateStudentPin = () => setStudentForm(prev => ({ ...prev, password: Math.floor(1000 + Math.random() * 9000).toString() }));
  const generateAdmissionNo = () => { const year = new Date().getFullYear().toString().slice(-2); const randomNum = Math.floor(1000 + Math.random() * 9000); setStudentForm(prev => ({ ...prev, admission_no: `CIS/${year}/${randomNum}` })); };

  useEffect(() => { if (activeTab === 'reg-staff' && !staffForm.password) generateStaffPin(); if (activeTab === 'reg-student' && !studentForm.password) generateStudentPin(); }, [activeTab]);

  const handleRegisterStaff = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const builtClass = staffArm ? `${staffBaseClass} ${staffArm}` : staffBaseClass;
      const finalClass = staffForm.role === 'Teacher' ? (builtClass || null) : null;
      const { error } = await supabase.from('staff').insert([{ full_name: staffForm.name, role: staffForm.role, email: staffForm.email, password_text: staffForm.password, assigned_class: finalClass, section: 'Primary' }]);
      if (error) throw error;
      toast.success(`Staff Created: ${staffForm.name}`);
      setStaffForm({ name: '', role: 'Teacher', email: '', password: '', section: 'Primary' }); setStaffBaseClass(""); setStaffArm(""); generateStaffPin(); fetchStats(); fetchTeachers();
    } catch (error: any) { console.error(error); toast.error(error.message); } finally { setLoading(false); }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const finalClass = studentArm ? `${studentBaseClass} ${studentArm}` : studentBaseClass;
      if (!finalClass) { toast.error("Please select a class"); return; }
      const { error } = await supabase.from('students').insert([{ full_name: studentForm.name, gender: studentForm.gender, admission_number: studentForm.admission_no, current_class: finalClass, dob: studentForm.dob, parent_phone: studentForm.parent_phone, parent_phone_2: studentForm.parent_phone_2, password_text: studentForm.password }]);
      if (error) throw error;
      toast.success(`Student Registered: ${studentForm.admission_no}`);
      setStudentForm({ name: '', gender: '', admission_no: '', dob: '', parent_phone: '', parent_phone_2: '', password: '' }); setStudentBaseClass(""); setStudentArm(""); generateStudentPin(); fetchStats(); fetchStudents();
    } catch (error: any) { console.error(error); toast.error(error.message); } finally { setLoading(false); }
  };

  const filteredStudents = studentList.filter(s => { const matchSearch = s.full_name.toLowerCase().includes(studentSearch.toLowerCase()) || (s.admission_number || "").toLowerCase().includes(studentSearch.toLowerCase()); const matchClass = studentClassFilter === "All" ? true : s.current_class === studentClassFilter; return matchSearch && matchClass; });
  const filteredTeachers = teacherList.filter(t => t.full_name.toLowerCase().includes(teacherSearch.toLowerCase()) || t.email.toLowerCase().includes(teacherSearch.toLowerCase()));

  // PROMOTION: derived values
  const promoSourceStudents = !promoFromBase ? [] : studentList.filter(s => {
    const c = s.current_class || '';
    return promoFromArm
      ? c === `${promoFromBase} ${promoFromArm}`
      : (c === promoFromBase || c.startsWith(`${promoFromBase} `));
  });
  const isGraduate = promoToBase === 'GRADUATE';
  const destArms = classArmsMap[promoToBase] || [];
  const destHasArms = !isGraduate && destArms.length > 0;

  // Always keep all destination classes available (including promoFromBase for arm reassignments)
  const destinationClassOptions = Object.keys(classArmsMap);

  const resolveStudentDest = (student: any): string | null => {
    if (!promoToBase) return null;
    if (isGraduate) return 'Graduated';
    if (destHasArms) {
      const arm = promoArmMap[student.id];
      return arm ? `${promoToBase} ${arm}` : null;
    }
    return promoToBase;
  };

  const promoSummary: Record<string, number> = {};
  if (promoFromBase && promoToBase) {
    promoSourceStudents
      .filter(s => selectedPromoIds.includes(s.id))
      .forEach(s => {
        const dest = resolveStudentDest(s);
        if (dest && dest.trim() !== (s.current_class || '').trim()) {
          promoSummary[dest] = (promoSummary[dest] || 0) + 1;
        }
      });
  }

  const handlePromotion = async () => {
    if (!promoFromBase || !promoToBase) {
      return toast.error("Select the source and destination classes.");
    }

    const chosen = promoSourceStudents.filter(s => selectedPromoIds.includes(s.id));
    if (chosen.length === 0) {
      return toast.error("No students selected.");
    }

    if (destHasArms) {
      const missing = chosen.filter(s => !promoArmMap[s.id]);
      if (missing.length > 0) {
        return toast.error(`${missing.length} selected student(s) have no arm assigned yet.`);
      }
    }

    // Filter out any student whose exact destination matches their exact current_class
    const movable = chosen.filter(s => {
      const dest = resolveStudentDest(s);
      return dest && dest.trim() !== (s.current_class || '').trim();
    });

    if (movable.length === 0) {
      return toast.error("Selected students are already in that exact class and arm.");
    }

    const groups: Record<string, string[]> = {};
    movable.forEach(s => {
      const dest = resolveStudentDest(s)!;
      (groups[dest] ||= []).push(s.id);
    });

    const entries = Object.entries(groups);
    const mark = (i: number, state: 'pending' | 'running' | 'done' | 'failed') =>
      setPromoProgress(p => p.map((x, j) => (j === i ? { ...x, state } : x)));

    setLoading(true);
    setPromoProgress(
      entries.map(([c, ids]) => ({
        label: `${c} · ${ids.length} student${ids.length > 1 ? 's' : ''}`,
        state: 'pending' as const,
      }))
    );

    let step = 0;
    try {
      for (; step < entries.length; step++) {
        const [dest, ids] = entries[step];
        mark(step, 'running');
        const { error } = await supabase
          .from('students')
          .update({ current_class: dest })
          .in('id', ids);
        if (error) throw error;
        mark(step, 'done');
      }

      toast.success(`${movable.length} student(s) ${isGraduate ? 'graduated' : 'updated'} successfully!`);
      setPromoFromBase("");
      setPromoFromArm("");
      setPromoToBase("");
      setPromoArmMap({});
      setSelectedPromoIds([]);
      fetchStudents();
      fetchStats();
      setTimeout(() => setPromoProgress([]), 4000);
    } catch (error: any) {
      console.error(error);
      mark(step, 'failed');
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredPendingBatches = pendingBatches.filter(b => 
    b.subject.toLowerCase().includes(pendingSearch.toLowerCase()) ||
    b.class_level.toLowerCase().includes(pendingSearch.toLowerCase()) ||
    b.teacher_name.toLowerCase().includes(pendingSearch.toLowerCase())
  );

  const filteredApprovedBatches = approvedBatches.filter(b => 
    b.subject.toLowerCase().includes(approvedSearch.toLowerCase()) ||
    b.class_level.toLowerCase().includes(approvedSearch.toLowerCase()) ||
    b.teacher_name.toLowerCase().includes(approvedSearch.toLowerCase())
  );

  const executeBatchAction = async (action: 'approve' | 'reject') => {
    if (!selectedBatch) return; 
    setLoading(true);
    try {
      const status = action === 'approve' ? 'approved' : 'rejected';
      const ids = selectedBatch.results.map(r => r.id);
      const { error } = await supabase.from('results').update({ status: status }).in('id', ids);
      if (error) throw error;

      toast.success(`Batch ${status.toUpperCase()} successfully!`); 
      setSelectedBatch(null); fetchStats(); fetchPendingResults(); fetchApprovedResults();
    } catch (e: any) { console.error(e); toast.error("Error updating results: " + e.message); } finally { setLoading(false); }
  };

  const deleteSingleResult = async (id: string) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('results').delete().eq('id', id);
      if (error) throw error;
      toast.success("Result deleted");
      fetchApprovedResults(); fetchStats();
      if (selectedApprovedBatch) {
        setSelectedApprovedBatch({ ...selectedApprovedBatch, results: selectedApprovedBatch.results.filter(r => r.id !== id), student_count: selectedApprovedBatch.student_count - 1 });
      }
    } catch (e: any) { console.error(e); toast.error(e.message); } finally { setLoading(false); }
  };

  const deleteBatchResults = async (batch: ResultBatch) => {
    setLoading(true);
    try {
      const ids = batch.results.map(r => r.id);
      const { error } = await supabase.from('results').delete().in('id', ids);
      if (error) throw error;
      toast.success("Batch completely deleted!");
      fetchApprovedResults(); fetchStats(); setSelectedApprovedBatch(null);
    } catch (e: any) { console.error(e); toast.error(e.message); } finally { setLoading(false); }
  };

  const deleteStudent = async (id: string) => {
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) { console.error(error); return toast.error(error.message); }
    toast.success("Deleted"); fetchStudents(); fetchStats();
  };

  const deleteStaff = async (id: string) => {
    const { error } = await supabase.from('staff').delete().eq('id', id);
    if (error) { console.error(error); return toast.error(error.message); }
    toast.success("Deleted"); fetchTeachers(); fetchStats();
  };

  const setupChecklist = [
    { label: 'Set the next-term resumption date', done: !!resumptionDate, tab: 'settings' },
    { label: 'Register Primary teachers', done: stats.teachers > 0, tab: 'reg-staff' },
    { label: 'Register Primary students', done: stats.students > 0, tab: 'reg-student' },
    { label: stats.pendingResults > 0 ? `Review pending results (${pendingBatches.length} batches)` : 'Review pending results', done: stats.pendingResults === 0, tab: 'approvals' },
    { label: 'Post a school news update', done: updates.length > 0, tab: 'updates' },
  ];
  const setupDone = setupChecklist.filter(i => i.done).length;

  const SidebarContent = () => (
    <div className="h-full flex flex-col text-white">
      <div className="p-8 text-center bg-emerald-950 border-b border-emerald-900">
        <div className="w-24 h-24 mx-auto rounded-full border-[3px] border-emerald-500 shadow-xl overflow-hidden bg-emerald-900 relative group">
          {headProfile?.passport_url ? <img src={headProfile.passport_url} className="w-full h-full object-cover"/> : <span className="flex items-center justify-center h-full text-2xl font-bold text-emerald-400">HT</span>}
          <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"><Camera className="text-white" size={24} /><input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} disabled={uploading} /></label>
        </div>
        <h3 className="font-bold text-lg mt-3 truncate">{headProfile?.full_name || 'Head Teacher'}</h3>
        <span className="text-[10px] bg-emerald-800/50 text-emerald-200 px-3 py-0.5 rounded-full uppercase tracking-wider">Primary Admin</span>
      </div>
      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto custom-scrollbar bg-emerald-950">
        {[
          { id: 'overview', label: 'Overview', icon: LayoutDashboard }, 
          { id: 'approvals', label: 'Pending Results', icon: FileCheck }, 
          { id: 'manage-results', label: 'Approved Results', icon: Archive }, 
          { id: 'broadsheet', label: 'Master Broadsheet', icon: FileText }, 
          { id: 'promotions', label: 'Promote Students', icon: TrendingUp }, 
          { id: 'reg-student', label: 'Register Student', icon: GraduationCap }, 
          { id: 'reg-staff', label: 'Register Teacher', icon: UserPlus }, 
          { id: 'updates', label: 'News & Events', icon: Megaphone }, 
          { id: 'students', label: 'Primary Students', icon: Users }, 
          { id: 'teachers', label: 'Primary Teachers', icon: GraduationCap }, 
          { id: 'settings', label: 'Settings', icon: Settings }
        ].map(item => (
          <button key={item.id} onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all font-medium ${activeTab === item.id ? 'bg-emerald-600 text-white shadow-lg translate-x-1' : 'hover:bg-emerald-900 text-emerald-100/70'}`}>
            <item.icon size={20} /> {item.label}
            {item.id === 'approvals' && stats.pendingResults > 0 && <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">{pendingBatches.length}</span>}
          </button>
        ))}
      </nav>
      <div className="p-6 bg-emerald-950 mt-auto"><button onClick={() => { localStorage.clear(); navigate('/'); }} className="w-full py-3 bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white rounded-xl flex items-center justify-center gap-2 font-bold transition-all"><LogOut size={18} /> Logout</button></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans">
      <SEO title="Head Teacher | Citadel" description="Academic Admin" noindex={true} />

      {/* PENDING BATCH DETAIL MODAL */}
      {selectedBatch && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in"><div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95"><div className="bg-emerald-800 p-6 text-white flex justify-between items-center shrink-0"><div><h2 className="text-xl font-bold flex items-center gap-2">{selectedBatch.class_level} - {selectedBatch.subject}</h2><p className="text-emerald-200 text-sm">{selectedBatch.student_count} Students Submitted</p></div><button onClick={() => setSelectedBatch(null)} className="text-emerald-200 hover:text-white"><XCircle size={28}/></button></div><div className="flex-1 overflow-y-auto p-6 bg-gray-50"><div className="bg-white border rounded-xl shadow-sm overflow-x-auto"><table className="w-full text-left text-sm whitespace-nowrap"><thead className="bg-gray-100 text-gray-700 font-bold border-b"><tr><th className="p-4">Student Name</th><th className="p-4 text-center">CQ</th><th className="p-4 text-center">HQ</th><th className="p-4 text-center">1st CA</th><th className="p-4 text-center">2nd CA</th><th className="p-4 text-center">Exam</th><th className="p-4 text-center">Total</th><th className="p-4 text-center">Grade</th></tr></thead><tbody className="divide-y">{selectedBatch.results.map((res: any) => { const currentTotal = (Number(res.class_quiz) || 0) + (Number(res.home_quiz) || 0) + (Number(res.ca1_score) || 0) + (Number(res.ca2_score) || 0) + (Number(res.exam_score) || 0); const { grade } = calculateGradeAndRemarks(currentTotal, selectedBatch.class_level); return (<tr key={res.id} className="hover:bg-emerald-50/50"><td className="p-4 font-medium text-gray-900 sticky left-0 bg-white group-hover:bg-emerald-50/50">{res.student_name}</td><td className="p-4 text-center text-gray-600">{res.class_quiz || '-'}</td><td className="p-4 text-center text-gray-600">{res.home_quiz || '-'}</td><td className="p-4 text-center text-gray-600">{res.ca1_score || '-'}</td><td className="p-4 text-center text-gray-600">{res.ca2_score || '-'}</td><td className="p-4 text-center text-gray-600">{res.exam_score}</td><td className="p-4 text-center font-bold text-emerald-900">{currentTotal}</td><td className={`p-4 text-center font-bold ${currentTotal >= 50 ? 'text-green-600' : 'text-red-500'}`}>{grade}</td></tr>); })}</tbody></table></div><div className="mt-8 flex justify-end"><div className="text-right border-t-2 border-gray-300 pt-2 px-4"><p className="text-xs text-gray-500 uppercase font-bold tracking-widest">Uploaded By</p><p className="text-lg font-serif font-bold text-emerald-800">{selectedBatch.teacher_name}</p><p className="text-xs text-gray-400 italic">Subject Teacher</p></div></div></div><div className="p-6 bg-white border-t flex justify-end gap-4 shrink-0"><CitadelHoldButton variant="danger" size="md" disabled={loading} icon={<XCircle size={16} />} hint="Press and hold to reject this batch" doneLabel="Rejected" onHold={() => executeBatchAction('reject')}>Hold to reject</CitadelHoldButton><CitadelHoldButton variant="emerald" size="md" disabled={loading} icon={<CheckCircle size={16} />} hint="Press and hold to approve this batch" doneLabel="Approved" onHold={() => executeBatchAction('approve')}>Hold to approve</CitadelHoldButton></div></div></div>
      )}

      {/* APPROVED BATCH DETAIL MODAL */}
      {selectedApprovedBatch && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in"><div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95"><div className="bg-emerald-600 p-6 text-white flex justify-between items-center shrink-0"><div><h2 className="text-xl font-bold flex items-center gap-2">{selectedApprovedBatch.class_level} - {selectedApprovedBatch.subject} <span className="bg-white text-emerald-700 text-xs px-2 py-0.5 rounded-full font-black">APPROVED</span></h2><p className="text-emerald-100 text-sm">{selectedApprovedBatch.student_count} Results Managed</p></div><button onClick={() => setSelectedApprovedBatch(null)} className="text-emerald-100 hover:text-white"><XCircle size={28}/></button></div><div className="flex-1 overflow-y-auto p-6 bg-gray-50"><div className="bg-white border rounded-xl shadow-sm overflow-x-auto"><table className="w-full text-left text-sm whitespace-nowrap"><thead className="bg-gray-100 text-gray-700 font-bold border-b"><tr><th className="p-4">Student Name</th><th className="p-4 text-center">CQ</th><th className="p-4 text-center">HQ</th><th className="p-4 text-center">1st CA</th><th className="p-4 text-center">2nd CA</th><th className="p-4 text-center">Exam</th><th className="p-4 text-center">Total</th><th className="p-4 text-center">Grade</th><th className="p-4 text-center">Action</th></tr></thead><tbody className="divide-y">{selectedApprovedBatch.results.map((res: any) => { const currentTotal = (Number(res.class_quiz) || 0) + (Number(res.home_quiz) || 0) + (Number(res.ca1_score) || 0) + (Number(res.ca2_score) || 0) + (Number(res.exam_score) || 0); const { grade } = calculateGradeAndRemarks(currentTotal, selectedApprovedBatch.class_level); return (<tr key={res.id} className="hover:bg-gray-50"><td className="p-4 font-medium text-gray-900 sticky left-0 bg-white">{res.student_name}</td><td className="p-4 text-center text-gray-600">{res.class_quiz || '-'}</td><td className="p-4 text-center text-gray-600">{res.home_quiz || '-'}</td><td className="p-4 text-center text-gray-600">{res.ca1_score || '-'}</td><td className="p-4 text-center text-gray-600">{res.ca2_score || '-'}</td><td className="p-4 text-center text-gray-600">{res.exam_score}</td><td className="p-4 text-center font-bold text-emerald-700">{currentTotal}</td><td className={`p-4 text-center font-bold ${currentTotal >= 50 ? 'text-green-600' : 'text-red-500'}`}>{grade}</td><td className="p-4 text-center"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} disabled={loading} hint="Press and hold to delete this result" doneLabel="Deleted" onHold={() => deleteSingleResult(res.id)}>Hold</CitadelHoldButton></td></tr>); })}</tbody></table></div></div><div className="p-6 bg-red-50 border-t border-red-100 flex justify-between items-center shrink-0"><p className="text-xs text-red-400 max-w-sm">Warning: Deleting the batch removes all results permanently.</p><CitadelHoldButton size="lg" holdTime={2000} icon={<Trash2 size={18} />} disabled={loading} hint="Press and hold to delete the entire batch" doneLabel="Batch deleted" onHold={() => deleteBatchResults(selectedApprovedBatch)}>Hold to delete entire batch</CitadelHoldButton></div></div></div>
      )}

      <aside className="hidden lg:block w-72 bg-[#0f172a] shadow-xl sticky top-0 h-screen z-30"><SidebarContent /></aside>
      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}><SheetContent side="left" className="p-0 w-72 bg-[#0f172a] border-none"><SidebarContent /></SheetContent></Sheet>

      <main className="flex-1 h-screen overflow-y-auto">
        <header className="lg:hidden p-4 bg-white border-b flex justify-between items-center sticky top-0 z-20"><button onClick={() => setIsMobileMenuOpen(true)}><Menu className="text-emerald-900" /></button><span className="font-bold text-emerald-900 text-lg"> <img src={logo} alt="School Logo" className="w-8 h-8 inline-block mr-2" /> Head Teacher Portal</span></header>

        <div className="p-6 md:p-10 max-w-7xl mx-auto">
          {pageLoading ? (
            <CitadelLoader block theme="emerald" label="Getting your dashboard ready…" steps={loadSteps} />
          ) : (
          <>
          {activeTab === 'overview' && ( <div className="animate-in fade-in space-y-6"> <div className="flex justify-between items-center"><h1 className="text-2xl font-bold text-gray-800">Dashboard Overview</h1><button onClick={() => {fetchPendingResults(); fetchApprovedResults(); toast.info("Data refreshed");}} className="bg-emerald-100 text-emerald-700 p-2 rounded hover:bg-emerald-200 transition-colors flex items-center gap-2 text-sm font-bold"><RefreshCw size={16} /> Refresh</button></div> <div className="grid grid-cols-1 md:grid-cols-3 gap-6"><div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100"><h3 className="text-gray-500 font-bold text-sm uppercase">Students (Primary/KG)</h3><p className="text-4xl font-bold text-emerald-900 mt-2">{stats.students}</p></div><div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100"><h3 className="text-gray-500 font-bold text-sm uppercase">Teachers (Primary)</h3><p className="text-4xl font-bold text-emerald-900 mt-2">{stats.teachers}</p></div><div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100"><h3 className="text-gray-500 font-bold text-sm uppercase">Pending Approvals</h3><p className="text-4xl font-bold text-orange-500 mt-2">{stats.pendingResults}</p></div></div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100">
              <div className="flex items-center justify-between mb-4"><h3 className="font-bold text-gray-800">Term Checklist</h3><span className="text-xs font-bold text-gray-400">{setupDone} of {setupChecklist.length} done</span></div>
              <div className="space-y-1">
                {setupChecklist.map(item => (
                  <button key={item.label} onClick={() => setActiveTab(item.tab)} className="w-full text-left flex items-center justify-between hover:bg-emerald-50/50 rounded-lg px-2 py-2 transition-colors">
                    <CitadelStatus theme="emerald" size={20} fontSize={14} status={item.done ? 'done' : 'pending'} label={item.label} strike />
                    {!item.done && <span className="text-xs font-bold text-emerald-700">Open →</span>}
                  </button>
                ))}
              </div>
            </div> </div> )}
          
          {activeTab === 'approvals' && ( 
            <div className="space-y-6 animate-in fade-in"> 
              <div className="flex justify-between items-center"> 
                <h1 className="text-2xl font-bold text-gray-800">Result Approvals</h1> 
                <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">{pendingBatches.length} Batches Pending</span> 
              </div> 

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-emerald-100 flex items-center relative">
                <Search className="text-gray-400 absolute left-6" size={18} />
                <input type="text" placeholder="Search by class, subject, or teacher..." value={pendingSearch} onChange={e => setPendingSearch(e.target.value)} className="w-full pl-12 p-2 bg-transparent outline-none text-gray-700 font-medium" />
              </div>

              {pendingLoading ? (
                <CitadelLoader block theme="emerald" label="Loading pending results…" />
              ) : filteredPendingBatches.length > 0 ? ( 
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"> 
                  {filteredPendingBatches.map(batch => ( 
                    <div key={batch.id} onClick={() => setSelectedBatch(batch)} className="bg-white border border-gray-200 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer group"> 
                      <div className="flex justify-between items-start mb-4"> 
                        <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors"><FileCheck size={24} /></div> 
                        <CitadelStatus theme="emerald" color="#c2410c" status="pending" size={16} fontSize={12} label="Pending" /> 
                      </div> 
                      <h3 className="text-lg font-bold text-gray-800">{batch.subject}</h3> 
                      <p className="text-sm font-medium text-gray-500 mb-1">{batch.class_level}</p> 
                      <div className="text-[10px] bg-gray-100 text-gray-500 px-2 py-1 rounded mt-2 inline-block font-bold tracking-widest uppercase">{batch.term} • {batch.session}</div> 
                      <div className="flex items-center gap-3 text-xs text-gray-400 border-t pt-4 mt-4"> 
                        <User size={14} /> <span className="truncate">{batch.teacher_name}</span> 
                        <span className="ml-auto font-bold text-gray-600">{batch.student_count} Students</span> 
                      </div> 
                    </div> 
                  ))} 
                </div> 
              ) : ( 
                <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-gray-300 text-gray-400"> 
                  <CheckCircle size={48} className="mx-auto mb-3 opacity-20 text-emerald-500"/> 
                  <p>{pendingSearch ? "No batches match your search." : "No pending results."}</p> 
                </div> 
              )} 
            </div> 
          )}
          
          {activeTab === 'manage-results' && ( 
            <div className="space-y-6 animate-in fade-in"> 
              <div className="flex justify-between items-center"> 
                <div> 
                  <h1 className="text-2xl font-bold text-gray-800">Manage Approved Results</h1> 
                  <p className="text-gray-500 text-sm mt-1">View or delete results that have already been approved.</p> 
                </div> 
                <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">{approvedBatches.length} Batches</span> 
              </div> 

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-green-100 flex items-center relative">
                <Search className="text-gray-400 absolute left-6" size={18} />
                <input type="text" placeholder="Search by class, subject, or teacher..." value={approvedSearch} onChange={e => setApprovedSearch(e.target.value)} className="w-full pl-12 p-2 bg-transparent outline-none text-gray-700 font-medium" />
              </div>

              {approvedLoading ? (
                <CitadelLoader block theme="emerald" label="Loading approved results…" />
              ) : filteredApprovedBatches.length > 0 ? ( 
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"> 
                  {filteredApprovedBatches.map(batch => ( 
                    <div key={batch.id} onClick={() => setSelectedApprovedBatch(batch)} className="bg-white border border-gray-200 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer group"> 
                      <div className="flex justify-between items-start mb-4"> 
                        <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors"><FileCheck size={24} /></div> 
                        <CitadelStatus theme="emerald" status="done" size={16} fontSize={12} label="Approved" /> 
                      </div> 
                      <h3 className="text-lg font-bold text-gray-800">{batch.subject}</h3> 
                      <p className="text-sm font-medium text-gray-500 mb-1">{batch.class_level}</p> 
                      <div className="text-[10px] bg-gray-100 text-gray-500 px-2 py-1 rounded mt-2 inline-block font-bold tracking-widest uppercase">{batch.term} • {batch.session}</div> 
                      <div className="flex items-center gap-3 text-xs text-gray-400 border-t pt-4 mt-4"> 
                        <User size={14} /> <span className="truncate">{batch.teacher_name}</span> 
                        <span className="ml-auto font-bold text-gray-600">{batch.student_count} Students</span> 
                      </div> 
                    </div> 
                  ))} 
                </div> 
              ) : ( 
                <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-gray-300 text-gray-400"> 
                  <Archive size={48} className="mx-auto mb-3 opacity-20 text-gray-400"/> 
                  <p>{approvedSearch ? "No approved batches match your search." : "No approved results to manage."}</p> 
                </div> 
              )} 
            </div> 
          )}

          {activeTab === 'broadsheet' && ( <div className="space-y-6 animate-in fade-in"> <style>{`@media print { body * { visibility: hidden; } #broadsheet-print-area, #broadsheet-print-area * { visibility: visible; } #broadsheet-print-area { position: absolute; left: 0; top: 0; width: 100%; } @page { size: landscape; margin: 10mm; } * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }`}</style> <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 print-hide"> <div className="space-y-1"> <h1 className="text-2xl font-bold text-gray-800">Master Broadsheet</h1> <p className="text-gray-500 text-sm">Select a class to generate the official result overview.</p> </div> {broadsheetData.length > 0 && ( <button onClick={() => window.print()} className="w-full sm:w-auto px-6 py-3 bg-emerald-800 text-white font-bold rounded-xl hover:bg-emerald-900 transition-all shadow-md flex items-center justify-center gap-2 shrink-0"> <Download size={18} /> Download PDF </button> )} </div> <div className="flex flex-col sm:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-emerald-100 print-hide items-end"> <div className="w-full"> <label className="text-xs font-bold text-gray-400 uppercase">1. Select Class</label> <select value={broadsheetBaseClass} onChange={e => { setBroadsheetBaseClass(e.target.value); setBroadsheetArm(""); setBroadsheetData([]); }} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-600 font-bold text-emerald-900"> <option value="">-- Select Class --</option> {Object.keys(classArmsMap).map(c => <option key={c} value={c}>{c}</option>)} </select> </div> {classArmsMap[broadsheetBaseClass]?.length > 0 && ( <div className="w-full"> <label className="text-xs font-bold text-emerald-600 uppercase">2. Select Arm</label> <select value={broadsheetArm} onChange={e => { setBroadsheetArm(e.target.value); setBroadsheetData([]); }} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-600 font-bold text-emerald-900"> <option value="">-- Select Arm --</option> {classArmsMap[broadsheetBaseClass].map(a => <option key={a} value={a}>{a}</option>)} </select> </div> )} <button onClick={fetchBroadsheet} disabled={loadingBroadsheet || !broadsheetBaseClass} className="w-full sm:w-auto px-8 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"> {loadingBroadsheet ? <RefreshCw className="animate-spin" size={18}/> : <FileText size={18}/>} Preview </button> </div> {loadingBroadsheet && ( <div className="print-hide"><CitadelLoader block theme="emerald" label="Building broadsheet…" /></div> )} {broadsheetData.length > 0 && ( <div id="broadsheet-print-area" className="bg-white p-6 md:p-10 rounded-2xl shadow-sm border border-emerald-100 relative"> <div className="text-center mb-8 border-b-2 border-emerald-800 pb-6"> <img src={logo} alt="Logo" className="w-20 h-20 mx-auto mb-3" /> <h2 className="text-2xl md:text-3xl font-black uppercase text-emerald-800 tracking-wide">Citadel of Knowledge International School</h2> <p className="text-md font-bold text-gray-500 mt-1 uppercase tracking-widest">Master Broadsheet Report</p> <div className="flex flex-wrap justify-center gap-4 md:gap-12 mt-6 text-sm font-bold text-emerald-800 bg-emerald-50 py-3 px-6 rounded-xl border border-emerald-100 w-fit mx-auto"> <span>CLASS: <span className="text-gray-700">{broadsheetArm ? `${broadsheetBaseClass} ${broadsheetArm}` : broadsheetBaseClass}</span></span> <span>TERM: <span className="text-gray-700">{globalSettings?.term}</span></span> <span>SESSION: <span className="text-gray-700">{globalSettings?.session}</span></span> </div> </div> <div className="overflow-x-auto print:overflow-visible"> <table className="w-full text-left text-sm whitespace-nowrap border-collapse border border-gray-300"> <thead className="bg-emerald-800 text-white"> <tr> <th className="p-3 border border-gray-300 sticky left-0 bg-emerald-800 z-10">Student Name</th> {broadsheetSubjects.map(sub => <th key={sub} className="p-3 border border-gray-300 text-center">{sub.substring(0, 8)}.</th>)} <th className="p-3 font-bold text-yellow-300 border border-gray-300 text-center bg-emerald-900">Total</th> <th className="p-3 font-bold text-emerald-300 border border-gray-300 text-center bg-emerald-900">Avg (%)</th> <th className="p-3 font-bold text-orange-300 border border-gray-300 text-center bg-emerald-900">Pos</th> </tr> </thead> <tbody className="divide-y divide-gray-200"> {broadsheetData.map((student, index) => ( <tr key={student.id} className="hover:bg-emerald-50 transition-colors"> <td className="p-3 font-bold text-gray-900 sticky left-0 bg-white border border-gray-300 drop-shadow-[2px_0_2px_rgba(0,0,0,0.02)]">{student.name}</td> {broadsheetSubjects.map(sub => { const isExcluded = isExcludedFromTotal(sub, broadsheetArm ? `${broadsheetBaseClass} ${broadsheetArm}` : broadsheetBaseClass); return <td key={sub} className={`p-3 text-gray-600 border border-gray-300 text-center font-medium ${isExcluded ? 'bg-orange-50/50' : ''}`}>{student.scores[sub] !== undefined ? student.scores[sub] : <span className="text-gray-300">-</span>}</td>; })} <td className="p-3 font-bold text-emerald-900 bg-emerald-50/50 border border-gray-300 text-center">{student.total}</td> <td className="p-3 font-bold text-emerald-700 bg-emerald-100/50 border border-gray-300 text-center">{student.average}%</td> <td className="p-3 font-bold text-orange-700 bg-orange-50/50 border border-gray-300 text-center"> {index + 1}<sup className="text-[10px] ml-0.5 text-gray-500">{index + 1 === 1 ? 'st' : index + 1 === 2 ? 'nd' : index + 1 === 3 ? 'rd' : 'th'}</sup> </td> </tr> ))} </tbody> </table> </div> <div className="mt-20 flex justify-between px-4 text-sm font-bold text-gray-800"> <div className="text-center"> <div className="w-40 md:w-56 border-b-2 border-gray-800 mb-2"></div> <p>Class Teacher's Signature</p> <p className="text-xs text-gray-500 font-medium mt-1 uppercase tracking-widest">{formTeacherName}</p> </div> <div className="text-center"> <div className="w-40 md:w-56 border-b-2 border-gray-800 mb-2"></div> <p>Head Teacher's Signature</p> <p className="text-xs text-gray-500 font-medium mt-1 uppercase tracking-widest">{headProfile?.full_name}</p> </div> </div> </div> )} </div> )}

          {activeTab === 'promotions' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">Promote Students</h1>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* FROM */}
                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                    <label className="text-xs font-bold text-gray-500 uppercase">From Class</label>
                    <select value={promoFromBase} onChange={e => { setPromoFromBase(e.target.value); setPromoFromArm(""); }} className="w-full p-3 bg-white border rounded-xl outline-none focus:border-emerald-500">
                      <option value="">Select Class</option>
                      {Object.keys(classArmsMap).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {classArmsMap[promoFromBase]?.length > 0 && (
                      <select value={promoFromArm} onChange={e => setPromoFromArm(e.target.value)} className="w-full p-3 bg-white border rounded-xl outline-none focus:border-emerald-500">
                        <option value="">All Arms</option>
                        {classArmsMap[promoFromBase].map(a => <option key={a} value={a}>{a}</option>)}
                      </select>
                    )}
                  </div>

                  {/* TO */}
                  <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-3">
                    <label className="text-xs font-bold text-gray-500 uppercase">Promote To</label>
                    <select
                      value={promoToBase}
                      onChange={e => setPromoToBase(e.target.value)}
                      className="w-full p-3 bg-white border rounded-xl outline-none focus:border-emerald-500"
                    >
                      <option value="">Select Destination</option>
                      {destinationClassOptions.map(c => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="GRADUATE">Graduate</option>
                    </select>
                    {destHasArms && (
                      <p className="text-xs text-emerald-700">
                        {promoToBase === promoFromBase
                          ? `Reassigning arms within ${promoToBase} — pick the new arm for each student below.`
                          : "Assign an arm to each student below."}
                      </p>
                    )}
                  </div>
                </div>

                {/* BULK ARM ASSIGN */}
                {destHasArms && promoSourceStudents.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-3 items-center bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
                    <span className="text-sm font-bold text-emerald-900">Quick assign:</span>
                    <select value={bulkArm} onChange={e => setBulkArm(e.target.value)} className="p-2 bg-white border rounded-lg outline-none">
                      <option value="">Select Arm</option>
                      {destArms.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <button
                      type="button"
                      disabled={!bulkArm || bulkTargetIds.length === 0}
                      onClick={() => {
                        setPromoArmMap(prev => { const next = { ...prev }; bulkTargetIds.forEach(id => next[id] = bulkArm); return next; });
                        setBulkTargetIds([]);
                      }}
                      className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg text-sm disabled:opacity-40"
                    >
                      Apply to {bulkTargetIds.length} ticked
                    </button>
                    <span className="text-xs text-gray-500">Tick students in the "Assign" column, pick an arm, apply.</span>
                  </div>
                )}
              </div>

              {/* STUDENT LIST */}
              {promoSourceStudents.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 overflow-hidden">
                  <div className="bg-slate-100 px-4 py-3 flex justify-between items-center border-b">
                    <span className="text-sm font-bold text-slate-700">
                      {selectedPromoIds.length} of {promoSourceStudents.length} will {isGraduate ? 'graduate' : 'be promoted'}
                    </span>
                    <button
                      type="button"
                      className="text-sm font-bold text-emerald-700 hover:underline"
                      onClick={() => setSelectedPromoIds(selectedPromoIds.length === promoSourceStudents.length ? [] : promoSourceStudents.map(s => s.id))}
                    >
                      {selectedPromoIds.length === promoSourceStudents.length ? 'Unselect All' : 'Select All'}
                    </button>
                  </div>
                  <div className="max-h-[450px] overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-gray-50 text-gray-600 border-b sticky top-0">
                        <tr>
                          <th className="p-3 text-center">Promote</th>
                          {destHasArms && <th className="p-3 text-center">Assign</th>}
                          <th className="p-3">Student</th>
                          <th className="p-3">Current Class</th>
                          <th className="p-3">{isGraduate ? 'Status' : 'New Class'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {promoSourceStudents.map(s => {
                          const checked = selectedPromoIds.includes(s.id);
                          return (
                            <tr key={s.id} className={checked ? 'bg-emerald-50/30' : 'opacity-60'}>
                              <td className="p-3 text-center">
                                <input type="checkbox" checked={checked} onChange={e =>
                                  setSelectedPromoIds(prev => e.target.checked ? [...prev, s.id] : prev.filter(id => id !== s.id))} />
                              </td>
                              {destHasArms && (
                                <td className="p-3 text-center">
                                  <input type="checkbox" disabled={!checked} checked={bulkTargetIds.includes(s.id)} onChange={e =>
                                    setBulkTargetIds(prev => e.target.checked ? [...prev, s.id] : prev.filter(id => id !== s.id))} />
                                </td>
                              )}
                              <td className="p-3 font-medium text-gray-900">{s.full_name}</td>
                              <td className="p-3 text-gray-500">{s.current_class}</td>
                              <td className="p-3">
                                {!checked ? (
                                  <span className="text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded">Repeating</span>
                                ) : isGraduate ? (
                                  <span className="text-xs font-bold bg-emerald-50 text-emerald-700 px-2 py-1 rounded">Will Graduate</span>
                                ) : destHasArms ? (
                                  <select
                                    value={promoArmMap[s.id] || ""}
                                    onChange={e => setPromoArmMap(prev => ({ ...prev, [s.id]: e.target.value }))}
                                    className={`p-2 border rounded-lg outline-none text-sm ${promoArmMap[s.id] ? 'bg-white' : 'bg-red-50 border-red-300'}`}
                                  >
                                    <option value="">Select arm</option>
                                    {destArms.map(a => <option key={a} value={a}>{a}</option>)}
                                  </select>
                                ) : (
                                  <span className="font-bold text-emerald-800">{promoToBase || '—'}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {promoFromBase && promoSourceStudents.length === 0 && (
                <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-gray-300 text-gray-400">No students found in this class.</div>
              )}

              {Object.keys(promoSummary).length > 0 && (
                <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm">
                  <p className="text-xs font-bold text-gray-500 uppercase mb-2">Review before you confirm</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(promoSummary).map(([c, n]) => (
                      <span key={c} className="text-sm font-bold bg-emerald-50 text-emerald-800 border border-emerald-100 px-3 py-1 rounded-full">{c} · {n}</span>
                    ))}
                  </div>
                </div>
              )}

              {promoProgress.length > 0 && (
                <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm space-y-3">
                  {promoProgress.map(p => (<div key={p.label}><CitadelStatus theme="emerald" status={p.state} label={p.label} /></div>))}
                </div>
              )}

              <CitadelHoldButton
                variant="emerald" size="lg" className="w-full" holdTime={2000}
                icon={<TrendingUp size={18} />}
                disabled={loading || !promoFromBase || !promoToBase || selectedPromoIds.length === 0}
                hint="Press and hold to confirm the promotion"
                doneLabel={isGraduate ? 'Graduated' : 'Promoted'}
                onHold={handlePromotion}
              >
                {isGraduate ? `Hold to graduate (${selectedPromoIds.length})` : `Hold to promote (${selectedPromoIds.length})`}
              </CitadelHoldButton>
            </div>
          )}

          {activeTab === 'reg-staff' && ( <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-emerald-100 max-w-2xl animate-in fade-in"> <h2 className="text-2xl font-bold text-gray-800 mb-6">Register Primary Teacher</h2> <form onSubmit={handleRegisterStaff} className="space-y-6"> <div className="grid grid-cols-1 md:grid-cols-2 gap-6"> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Full Name</label><input required type="text" value={staffForm.name} onChange={e => setStaffForm({...staffForm, name: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none" placeholder="Mr. Name" /></div> <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Email (Auto)</label><input readOnly value={staffForm.email} className="w-full p-3 bg-gray-100 border rounded-xl text-gray-500 outline-none" /></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Assign Class (Optional)</label><select value={staffBaseClass} onChange={e => { setStaffBaseClass(e.target.value); setStaffArm(""); }} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none"><option value="">Subject Teacher Only</option>{Object.keys(classArmsMap).map(c=><option key={c} value={c}>{c}</option>)}</select></div> {classArmsMap[staffBaseClass]?.length > 0 ? ( <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Assign Arm</label><select value={staffArm} onChange={e => setStaffArm(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none"><option value="">Select Arm</option>{classArmsMap[staffBaseClass].map(a=><option key={a} value={a}>{a}</option>)}</select></div> ) : <div></div>} </div> <button disabled={loading} type="submit" className="w-full py-4 bg-emerald-800 text-white font-bold rounded-xl shadow-lg hover:bg-emerald-900">{loading ? 'Creating...' : 'Register Teacher'}</button> </form> </div> )}
          
          {activeTab === 'reg-student' && ( <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-emerald-100 max-w-2xl animate-in fade-in"> <h2 className="text-2xl font-bold text-gray-800 mb-6">Register Primary Student</h2> <form onSubmit={handleRegisterStudent} className="space-y-6"> <div className="grid grid-cols-1 md:grid-cols-2 gap-6"> <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Full Name</label><input required type="text" value={studentForm.name} onChange={e => setStudentForm({...studentForm, name: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none" /></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Gender</label><select required value={studentForm.gender} onChange={e => setStudentForm({...studentForm, gender: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none"><option value="">Select</option><option>Male</option><option>Female</option></select></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">DOB</label><input required type="date" value={studentForm.dob} onChange={e => setStudentForm({...studentForm, dob: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none" /></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Class</label><select required value={studentBaseClass} onChange={e => { setStudentBaseClass(e.target.value); setStudentArm(""); }} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none"><option value="">Select</option>{Object.keys(classArmsMap).map(c=><option key={c} value={c}>{c}</option>)}</select></div> {classArmsMap[studentBaseClass]?.length > 0 ? ( <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Arm</label><select required value={studentArm} onChange={e => setStudentArm(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none"><option value="">Select Arm</option>{classArmsMap[studentBaseClass].map(a=><option key={a} value={a}>{a}</option>)}</select></div> ) : <div></div>} <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Admission Number</label><div className="flex gap-2"><input required type="text" value={studentForm.admission_no} onChange={e => setStudentForm({...studentForm, admission_no: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none" placeholder="e.g. CIS/24/1707" /><button type="button" onClick={generateAdmissionNo} className="p-3 bg-emerald-100 text-emerald-700 font-bold rounded-xl whitespace-nowrap hover:bg-emerald-200 transition-colors">Auto Gen</button></div></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Parent Phone 1</label><input required type="tel" value={studentForm.parent_phone} onChange={e => setStudentForm({...studentForm, parent_phone: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none" /></div> <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Parent Phone 2</label><input type="tel" value={studentForm.parent_phone_2} onChange={e => setStudentForm({...studentForm, parent_phone_2: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-emerald-500 outline-none" /></div> </div> <button disabled={loading} type="submit" className="w-full py-4 bg-emerald-800 text-white font-bold rounded-xl shadow-lg hover:bg-emerald-900">{loading ? 'Registering...' : 'Register Student'}</button> </form> </div> )}
          
          {activeTab === 'updates' && ( <div className="space-y-6 animate-in fade-in"> <h1 className="text-2xl font-bold text-gray-800">Manage News & Updates</h1> <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100 flex flex-col md:flex-row gap-4 items-end"><div className="w-full"><label className="text-xs font-bold text-gray-400 uppercase">Title</label><input type="text" className="w-full p-3 bg-gray-50 border rounded-xl" placeholder="e.g. Inter-House Sports" value={newUpdate.title} onChange={e => setNewUpdate({...newUpdate, title: e.target.value})} /></div><div className="w-full md:w-48"><label className="text-xs font-bold text-gray-400 uppercase">Category</label><select className="w-full p-3 bg-gray-50 border rounded-xl" value={newUpdate.category} onChange={e => setNewUpdate({...newUpdate, category: e.target.value})}><option>Event</option><option>Holiday</option><option>Admission</option><option>News</option></select></div><div className="w-full md:w-48"><label className="text-xs font-bold text-gray-400 uppercase">Date</label><input type="date" className="w-full p-3 bg-gray-50 border rounded-xl" value={newUpdate.event_date} onChange={e => setNewUpdate({...newUpdate, event_date: e.target.value})} /></div><button onClick={postUpdate} disabled={loading} className="px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 flex items-center gap-2">{loading ? 'Posting...' : <><Plus size={18}/> Post</>}</button></div> <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-emerald-50 text-emerald-900 border-b border-emerald-100"><tr><th className="p-4">Title</th><th className="p-4">Category</th><th className="p-4">Date</th><th className="p-4 text-right">Action</th></tr></thead><tbody className="divide-y divide-emerald-50">{updates.map(update => (<tr key={update.id} className="hover:bg-emerald-50/50"><td className="p-4 font-bold">{update.title}</td><td className="p-4"><span className="bg-emerald-100 text-emerald-800 px-2 py-1 rounded text-xs font-bold">{update.category}</span></td><td className="p-4 text-gray-500">{new Date(update.event_date).toDateString()}</td><td className="p-4 text-right"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to remove this update" doneLabel="Removed" onHold={() => deleteUpdate(update.id)}>Hold</CitadelHoldButton></td></tr>))}{updates.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-gray-400">No updates posted yet.</td></tr>}</tbody></table></div> </div> )}
          
          {activeTab === 'students' && ( <div className="space-y-6 animate-in fade-in"> <h1 className="text-2xl font-bold text-gray-800">Primary/KG Students Database</h1> <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-emerald-100 mb-6"> <div className="flex-1 relative"> <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} /> <input type="text" placeholder="Search by student name or admission number..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} className="w-full pl-12 p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none text-gray-700 focus:ring-2 focus:ring-emerald-600 transition-all" /> </div> </div> <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 overflow-x-auto"> <table className="w-full text-left text-sm"><thead className="bg-emerald-800 text-white"><tr><th className="p-4">Student</th><th className="p-4">Class</th><th className="p-4">Admission No</th><th className="p-4">Date of Birth</th><th className="p-4">Parent Phone</th><th className="p-4">Action</th></tr></thead> <tbody className="divide-y divide-emerald-50"> {filteredStudents.map(s => ( <tr key={s.id} className="hover:bg-emerald-50/50"> <td className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-emerald-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">{s.passport_url ? <img src={s.passport_url} className="w-full h-full object-cover"/> : <span className="font-bold text-emerald-700">{s.full_name[0]}</span>}</div><span className="font-bold text-gray-900">{s.full_name}</span></td> <td className="p-4">{s.current_class}</td><td className="p-4 font-mono text-sm">{s.admission_number}</td><td className="p-4">{s.dob || 'N/A'}</td><td className="p-4">{s.parent_phone}</td> <td className="p-4"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to delete this student" doneLabel="Deleted" onHold={() => deleteStudent(s.id)}>Hold</CitadelHoldButton></td> </tr> ))} {filteredStudents.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-gray-400">No students found.</td></tr>} </tbody> </table> </div> </div> )}
          
          {activeTab === 'teachers' && ( <div className="space-y-6 animate-in fade-in"> <h1 className="text-2xl font-bold text-gray-800">Primary Teachers Database</h1> <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-emerald-100 mb-6"> <div className="flex-1 relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} /><input type="text" placeholder="Search teacher by name or email..." value={teacherSearch} onChange={e => setTeacherSearch(e.target.value)} className="w-full pl-10 p-2 bg-gray-50 border rounded-xl outline-none focus:ring-2 focus:ring-emerald-600" /></div> </div> <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 overflow-x-auto"><table className="w-full text-left text-sm "><thead className="bg-emerald-800 text-white"><tr><th className="p-4">Name</th><th className="p-4">Role</th><th className="p-4">Assigned Class</th><th className="p-4">Email</th><th className="p-4">Action</th></tr></thead><tbody className="divide-y divide-emerald-50">{filteredTeachers.map(t => (<tr key={t.id} className="hover:bg-emerald-50/50 transition-colors"><td className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-emerald-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">{t.passport_url ? <img src={t.passport_url} className="w-full h-full object-cover"/> : <span className="font-bold text-emerald-700">{t.full_name[0]}</span>}</div><span className="font-bold text-gray-900">{t.full_name}</span></td><td className="p-4"><span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-bold uppercase tracking-wider">{t.role}</span></td><td className="p-4"><span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">{t.assigned_class ? `${t.assigned_class}` : `Subject Teacher`}</span></td><td className="p-4 text-gray-600">{t.email}</td><td className="p-4"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to delete this teacher" doneLabel="Deleted" onHold={() => deleteStaff(t.id)}>Hold</CitadelHoldButton></td></tr>))}{filteredTeachers.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-gray-400">No primary teachers found.</td></tr>}</tbody></table></div> </div> )}
          
          {activeTab === 'settings' && ( <div className="space-y-6 animate-in fade-in"> <h1 className="text-2xl font-bold text-gray-800">School Configuration</h1> <div className="bg-white p-8 rounded-2xl shadow-sm border border-emerald-100 max-w-2xl"> <div className="mb-10 pb-10 border-b border-gray-100"> <div className="flex items-center gap-3 mb-6"> <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><FileText size={20}/></div> <div><h3 className="font-bold text-gray-800">Current Academic Term</h3><p className="text-xs text-gray-500">This dictates where new results are uploaded to.</p></div> </div> <div className="grid grid-cols-2 gap-4 mb-4"> <div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Active Session</label><div className="text-lg font-bold text-emerald-900">{globalSettings.session || 'Not Set'}</div></div> <div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Active Term</label><div className="text-lg font-bold text-emerald-900">{globalSettings.term || 'Not Set'}</div></div> </div> <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200"> <div> <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Update Session</label> <input type="text" value={newGlobalSession} onChange={(e) => setNewGlobalSession(e.target.value)} placeholder="e.g. 2025/2026" className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" /> </div> <div> <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Update Term</label> <select value={newGlobalTerm} onChange={(e) => setNewGlobalTerm(e.target.value)} className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"> <option>1st Term</option><option>2nd Term</option><option>3rd Term</option> </select> </div> <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center gap-3"><CitadelHoldButton variant="emerald" size="md" className="w-full sm:w-auto" holdTime={1200} disabled={loading} hint="Press and hold to change the term & session" doneLabel="Updated" onHold={updateGlobalSettings}>Hold to update term & session</CitadelHoldButton><InlineStatus state={termStatus.status} theme="emerald" labels={{ running: "Updating…", done: "Term & session updated", failed: "Update failed" }} /></div> </div> </div> <div className="flex items-center gap-3 mb-6"><div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><Calendar size={20}/></div><div><h3 className="font-bold text-gray-800">Resumption Date</h3><p className="text-xs text-gray-500">Appears on Student Report Cards.</p></div></div> <div className="space-y-4"><div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Current Setting</label><div className="text-lg font-bold text-emerald-900">{resumptionDate || 'Not Set'}</div></div><div className="pt-4 border-t border-gray-100"><label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Update Date</label><div className="flex gap-4"><input type="text" placeholder="e.g. January 12th, 2026" className="flex-1 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" value={newResumptionDate} onChange={(e) => setNewResumptionDate(e.target.value)} /><button onClick={updateResumptionDate} disabled={loading} className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all disabled:opacity-50">{loading ? 'Saving...' : 'Save'}</button><InlineStatus state={resumeStatus.status} theme="emerald" labels={{ running: "Saving…", done: "Date saved", failed: "Not saved" }} /></div></div></div> </div> </div> )}
          </>
          )}

        </div>
      </main>
    </div>
  );
};

export default HeadTeacherDashboard;