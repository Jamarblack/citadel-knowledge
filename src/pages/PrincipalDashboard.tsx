import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, Users, FileCheck, LogOut, Archive,
  Menu, CheckCircle, XCircle, User, AlertTriangle, 
  Camera, Settings, Calendar, Megaphone, Trash2, Plus,
  GraduationCap, UserPlus, TrendingUp, Filter, Search, FileText, RefreshCw, Download
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import SEO from "@/components/SEO";
import CitadelLoader from "@/components/CitadelLoader";
import CitadelHoldButton from "@/components/CitadelHoldButton";
import CitadelStatus, { InlineStatus, useActionStatus } from "@/components/CitadelStatus";
import logo from "/school-logo.png";

type ResultBatch = { id: string; class_level: string; subject: string; teacher_name: string; student_count: number; results: any[]; };

const SECONDARY_CLASSES = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
const JUNIOR_CLASSES = ['JSS 1', 'JSS 2', 'JSS 3'];
const JSS_SUBJECT_COUNT = 15;
const JSS_MAX_TOTAL = JSS_SUBJECT_COUNT * 100; 

const secondaryGrade = (score: number) => {
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  if (score >= 50) return 'D';
  if (score >= 45) return 'E';
  return 'F';
};

const PrincipalDashboard = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [principalProfile, setPrincipalProfile] = useState<any>(null);
  
  const [stats, setStats] = useState({ students: 0, teachers: 0, pendingResults: 0 });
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

  // LOADING STATES (drive the CitadelLoader)
  const [pageLoading, setPageLoading] = useState(true);
  const [loadSteps, setLoadSteps] = useState<string[]>(["Signing you in"]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(true);

  const [studentSearch, setStudentSearch] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("All");
  const [teacherSearch, setTeacherSearch] = useState("");
  
  const [pendingSearch, setPendingSearch] = useState("");
  const [approvedSearch, setApprovedSearch] = useState("");

  const [staffForm, setStaffForm] = useState({ name: '', role: 'Teacher', email: '', password: '', section: 'Secondary', assigned_class: '' });
  const [studentForm, setStudentForm] = useState({ name: '', gender: '', admission_no: '', class: '', dob: '', parent_phone: '', parent_phone_2: '', password: '' });
  const [promoFrom, setPromoFrom] = useState("");
  const [promoTo, setPromoTo] = useState("");
  const [selectedPromoStudents, setSelectedPromoStudents] = useState<string[]>([]);
  const [promoSearch, setPromoSearch] = useState("");

  const [broadsheetData, setBroadsheetData] = useState<any[]>([]);
  const [broadsheetClass, setBroadsheetClass] = useState("");
  const [broadsheetTerm, setBroadsheetTerm] = useState("");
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
        step('Loading students & teachers');
        await Promise.all([fetchStats(), fetchStudents(), fetchTeachers()]);
        step('Loading results');
        await Promise.all([fetchPendingResults(), fetchApprovedResults()]);
        step('Loading term, news & settings');
        await Promise.all([fetchConfig(), fetchUpdates(), fetchSettings()]);
      } catch (err) { console.error(err); }
      finally { setPageLoading(false); }
    };
    boot();
  }, []);

  const fetchProfile = async (id: string) => {
    const { data } = await supabase.from('staff').select('*').eq('id', id).single();
    if (data) setPrincipalProfile(data);
  };

  const fetchSettings = async () => {
    const { data } = await supabase.from('school_settings').select('*').single();
    if (data) {
      setGlobalSettings({ session: data.current_session, term: data.current_term });
      setNewGlobalSession(data.current_session);
      setNewGlobalTerm(data.current_term);
    }
  };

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

  const fetchUpdates = async () => {
    const { data } = await supabase.from('school_updates').select('*').order('event_date', { ascending: true });
    if (data) setUpdates(data);
  };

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
  
  const fetchConfig = async () => {
    const { data } = await supabase.from('school_config').select('next_term_begins').limit(1).maybeSingle();
    if (data) { setResumptionDate(data.next_term_begins); setNewResumptionDate(data.next_term_begins); }
  };

  const updateResumptionDate = async () => {
    if (!newResumptionDate) return;
    setLoading(true);
    try {
      resumeStatus.start();
      const r1 = await supabase.from('school_config').upsert({ section_type: 'Secondary', next_term_begins: newResumptionDate }, { onConflict: 'section_type' });
      if (r1.error) throw r1.error;
      const r2 = await supabase.from('school_config').upsert({ section_type: 'Primary', next_term_begins: newResumptionDate }, { onConflict: 'section_type' });
      if (r2.error) throw r2.error;
      toast.success("Resumption Date Updated for ALL Students!"); resumeStatus.succeed();
      setResumptionDate(newResumptionDate);
    } catch (e: any) { console.error(e); toast.error(e.message); resumeStatus.fail(); } finally { setLoading(false); }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files?.length || !principalProfile) return;
    setUploading(true);
    try {
      const file = event.target.files[0];
      const filePath = `staff_${principalProfile.id}_${Math.random()}.${file.name.split('.').pop()}`;
      const up = await supabase.storage.from('passports').upload(filePath, file);
      if (up.error) throw up.error;
      const { data: { publicUrl } } = supabase.storage.from('passports').getPublicUrl(filePath);
      const { error } = await supabase.from('staff').update({ passport_url: publicUrl }).eq('id', principalProfile.id);
      if (error) throw error;
      setPrincipalProfile({ ...principalProfile, passport_url: publicUrl }); toast.success("Profile Photo Updated");
    } catch (e: any) { console.error(e); toast.error("Upload failed: " + e.message); } finally { setUploading(false); }
  };

  const fetchStats = async () => {
    const { count: sCount } = await supabase.from('students').select('*', { count: 'exact', head: true }).in('current_class', SECONDARY_CLASSES); 
    const { count: tCount } = await supabase.from('staff').select('*', { count: 'exact', head: true }).eq('role', 'Teacher').eq('section', 'Secondary');
    const { count: rCount } = await supabase.from('results').select('*', { count: 'exact', head: true }).eq('status', 'pending').in('class_level', SECONDARY_CLASSES);
    setStats({ students: sCount || 0, teachers: tCount || 0, pendingResults: rCount || 0 });
  };

  const fetchStudents = async () => {
    const { data } = await supabase.from('students').select('*').in('current_class', SECONDARY_CLASSES).order('full_name', { ascending: true });
    setStudentList(data || []);
  };

  const fetchTeachers = async () => {
    const { data } = await supabase.from('staff').select('*').eq('role', 'Teacher').eq('section', 'Secondary').order('full_name', { ascending: true });
    setTeacherList(data || []);
  };

  // RESULTS: Supabase returns max 1000 rows per request, so page through them
  const fetchResultRows = async (status: 'pending' | 'approved') => {
    let all: any[] = [];
    let offset = 0;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await supabase.from('results').select('*').eq('status', status).in('class_level', SECONDARY_CLASSES).order('id', { ascending: true }).range(offset, offset + 999);
      if (error) throw error;
      if (data && data.length > 0) { all = [...all, ...data]; offset += 1000; if (data.length < 1000) hasMore = false; } else { hasMore = false; }
    }
    return all;
  };

  const groupIntoBatches = (rows: any[]) => {
    const groups: { [key: string]: ResultBatch } = {};
    rows.forEach((row) => {
      if (!row || !row.class_level) return;
      const key = `${row.class_level}-${row.subject}`;
      if (!groups[key]) groups[key] = { id: key, class_level: row.class_level, subject: row.subject || 'Unknown Subject', teacher_name: row.teacher_name || 'Unknown', student_count: 0, results: [] };
      groups[key].results.push(row); groups[key].student_count++;
    });
    return Object.values(groups).sort((a, b) => a.class_level.localeCompare(b.class_level));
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

  useEffect(() => {
    if (globalSettings.term && !broadsheetTerm) setBroadsheetTerm(globalSettings.term);
  }, [globalSettings.term]);

  const fetchBroadsheet = async () => {
    if (!broadsheetClass) return toast.error("Please select a class first.");
    if (!broadsheetTerm) return toast.error("Please select a term first.");
    setLoadingBroadsheet(true);
    setBroadsheetData([]);

    try {
      const { data: formTeacher } = await supabase.from('staff').select('full_name').eq('assigned_class', broadsheetClass).maybeSingle();
      setFormTeacherName(formTeacher?.full_name || 'Class Teacher');

      const isJunior = JUNIOR_CLASSES.includes(broadsheetClass);

      let data: any[] = [];
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const { data: page, error } = await supabase.from('results').select('*')
          .eq('class_level', broadsheetClass).eq('status', 'approved').eq('term', broadsheetTerm).eq('session', globalSettings.session)
          .order('id', { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        if (page && page.length > 0) { data = [...data, ...page]; offset += 1000; if (page.length < 1000) hasMore = false; } else { hasMore = false; }
      }

      const studentsMap: any = {};
      const subjectsSet = new Set<string>();

      data.forEach(row => {
        const totalScore = Number(row.total_score) || 0;
        if (totalScore > 0) {
          subjectsSet.add(row.subject);
          if (!studentsMap[row.student_id]) {
            studentsMap[row.student_id] = { id: row.student_id, name: row.student_name, total: 0, subjectCount: 0, scores: {}, t1Total: 0, t2Total: 0, term3Total: 0 };
          }
          studentsMap[row.student_id].scores[row.subject] = totalScore;
          studentsMap[row.student_id].total += totalScore;
          studentsMap[row.student_id].subjectCount += 1; 
  
          studentsMap[row.student_id].t1Total += Number(row.t1_total) || 0;
          studentsMap[row.student_id].t2Total += Number(row.t2_total) || 0;
          studentsMap[row.student_id].term3Total += (Number(row.ca1_score) || 0) + (Number(row.ca2_score) || 0) + (Number(row.exam_score) || 0);
        }
      });

      setBroadsheetSubjects(Array.from(subjectsSet));
      const isThirdTerm = broadsheetTerm === '3rd Term';

      const processedData = Object.values(studentsMap)
        .filter((s: any) => s.subjectCount > 0) 
        .map((s: any) => {
          const yearSum = isThirdTerm ? (s.t1Total + s.t2Total + s.term3Total) : null;
          const average = isThirdTerm
            ? (isJunior
                ? Number(((yearSum! / (3 * JSS_MAX_TOTAL)) * 100).toFixed(1))
                : (s.subjectCount > 0 ? Number((yearSum! / (3 * s.subjectCount)).toFixed(1)) : 0))
            : (isJunior
                ? Number(((s.total / JSS_MAX_TOTAL) * 100).toFixed(1))
                : (s.subjectCount > 0 ? Number((s.total / s.subjectCount).toFixed(1)) : 0));
          return { ...s, average };
      }).sort((a: any, b: any) => b.average - a.average);

      setBroadsheetData(processedData);
      if (processedData.length > 0) toast.success("Broadsheet Generated!");
      else toast.info("No approved results found for this class yet.");
    } catch (e: any) {
      console.error(e);
      toast.error("Failed to load broadsheet: " + e.message);
    } finally {
      setLoadingBroadsheet(false);
    }
  };

  const downloadBroadsheet = () => {
    if (broadsheetData.length === 0) return;
    const isJunior = JUNIOR_CLASSES.includes(broadsheetClass);
    const isThirdTerm = broadsheetTerm === '3rd Term';
    
    const headers = [
      'Student Name', ...broadsheetSubjects,
      ...(isThirdTerm ? ['1st Term Total', '2nd Term Total', '3rd Term Total'] : ['Total Score']),
      'Average (%)', ...(isJunior ? ['Position'] : [])
    ];
    let csvContent = headers.join(',') + '\n';

    broadsheetData.forEach((student, index) => {
      const row = [
        `"${student.name}"`, 
        ...broadsheetSubjects.map(sub => student.scores[sub] !== undefined ? student.scores[sub] : '-'),
        ...(isThirdTerm ? [student.t1Total, student.t2Total, student.term3Total] : [student.total]),
        student.average,
        ...(isJunior ? [index + 1] : [])
      ];
      csvContent += row.join(',') + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${broadsheetClass}_Broadsheet.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Download started!");
  };

  useEffect(() => {
    if (!staffForm.name) return;
    const parts = staffForm.name.replace(/^(Mr\.|Mrs\.|Miss\.|Mr|Mrs|Miss)\s+/i, "").trim().split(" ");
    if (parts.length >= 2) setStaffForm(prev => ({ ...prev, email: `${parts[0][0].toLowerCase()}${parts[parts.length - 1].toLowerCase()}@citadelschool.edu.ng` }));
  }, [staffForm.name]);

  const generateStaffPin = () => setStaffForm(prev => ({ ...prev, password: Math.floor(1000 + Math.random() * 9000).toString() }));
  const generateStudentPin = () => setStudentForm(prev => ({ ...prev, password: Math.floor(1000 + Math.random() * 9000).toString() }));
  const generateAdmissionNo = () => {
    const year = new Date().getFullYear().toString().slice(-2);
    const nextYear = (parseInt(year) + 1).toString();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    setStudentForm(prev => ({ ...prev, admission_no: `CKIC/${year}/${nextYear}/${randomNum}` }));
  };

  useEffect(() => {
    if (activeTab === 'reg-staff' && !staffForm.password) generateStaffPin();
    if (activeTab === 'reg-student' && !studentForm.password) generateStudentPin();
  }, [activeTab]);

  const handleRegisterStaff = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const finalClass = staffForm.role === 'Teacher' ? (staffForm.assigned_class || null) : null;
      const { error } = await supabase.from('staff').insert([{ full_name: staffForm.name, role: staffForm.role, email: staffForm.email, password_text: staffForm.password, assigned_class: finalClass, section: 'Secondary' }]);
      if (error) throw error;
      toast.success(`Staff Created: ${staffForm.name}`); setStaffForm({ name: '', role: 'Teacher', email: '', password: '', section: 'Secondary', assigned_class: '' }); generateStaffPin(); fetchStats(); fetchTeachers();
    } catch (error: any) { console.error(error); toast.error(error.message); } finally { setLoading(false); }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const { error } = await supabase.from('students').insert([{ full_name: studentForm.name, gender: studentForm.gender, admission_number: studentForm.admission_no, current_class: studentForm.class, dob: studentForm.dob, parent_phone: studentForm.parent_phone, parent_phone_2: studentForm.parent_phone_2, password_text: studentForm.password }]);
      if (error) throw error;
      toast.success(`Student Registered: ${studentForm.admission_no}`); setStudentForm({ name: '', gender: '', admission_no: '', class: '', dob: '', parent_phone: '', parent_phone_2: '', password: '' }); generateStudentPin(); fetchStats(); fetchStudents();
    } catch (error: any) { console.error(error); toast.error(error.message); } finally { setLoading(false); }
  };

  // PROMOTION SELECTION HELPERS
  const promoEligibleStudents = studentList.filter(s => s.current_class === promoFrom);

  const filteredPromoStudents = promoEligibleStudents.filter(s =>
    s.full_name.toLowerCase().includes(promoSearch.toLowerCase()) ||
    (s.admission_number || "").toLowerCase().includes(promoSearch.toLowerCase())
  );

  useEffect(() => {
    if (!promoFrom) {
      setSelectedPromoStudents([]);
      setPromoSearch("");
      return;
    }
    const ids = studentList
      .filter(s => s.current_class === promoFrom)
      .map(s => s.id);
    setSelectedPromoStudents(ids);
    setPromoSearch("");
  }, [promoFrom, studentList]);

  const togglePromoStudent = (id: string) => {
    setSelectedPromoStudents(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllPromo = () => {
    const allFilteredIds = filteredPromoStudents.map(s => s.id);
    const allSelected = allFilteredIds.length > 0 && allFilteredIds.every(id => selectedPromoStudents.includes(id));
    if (allSelected) {
      setSelectedPromoStudents(prev => prev.filter(id => !allFilteredIds.includes(id)));
    } else {
      setSelectedPromoStudents(prev => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const handlePromotion = async () => {
    if (!promoFrom || !promoTo) return toast.error("Please select both classes.");
    if (promoFrom === promoTo) return toast.error("Source and destination classes are the same.");
    if (selectedPromoStudents.length === 0) return toast.error("Please select at least one student to promote.");

    setLoading(true);
    const count = selectedPromoStudents.length;
    setPromoProgress([{ label: `${promoFrom} → ${promoTo} · ${count} selected student${count > 1 ? 's' : ''}`, state: 'running' }]);
    try {
      const { error } = await supabase.from('students').update({ current_class: promoTo }).in('id', selectedPromoStudents);
      if (error) throw error;
      setPromoProgress(p => p.map(x => ({ ...x, state: 'done' as const })));
      toast.success(`Successfully promoted ${count} student${count > 1 ? 's' : ''} to ${promoTo}!`);
      setPromoFrom(""); setPromoTo(""); setSelectedPromoStudents([]); setPromoSearch("");
      fetchStudents(); fetchStats();
      setTimeout(() => setPromoProgress([]), 4000);
    } catch (error: any) {
      console.error(error);
      setPromoProgress(p => p.map(x => ({ ...x, state: 'failed' as const })));
      toast.error(error.message);
    } finally { setLoading(false); }
  };

  const getClassOptions = () => ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3', 'Graduated'];
  
  const filteredStudents = studentList.filter(s => {
    const matchSearch = s.full_name.toLowerCase().includes(studentSearch.toLowerCase()) || (s.admission_number || "").toLowerCase().includes(studentSearch.toLowerCase());
    const matchClass = studentClassFilter === "All" ? true : s.current_class === studentClassFilter;
    return matchSearch && matchClass;
  });

  const filteredTeachers = teacherList.filter(t => t.full_name.toLowerCase().includes(teacherSearch.toLowerCase()) || t.email.toLowerCase().includes(teacherSearch.toLowerCase()));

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
    if (!selectedBatch) return; setLoading(true);
    try {
      const status = action === 'approve' ? 'approved' : 'rejected';
      const ids = selectedBatch.results.map(r => r.id);
      const { error } = await supabase.from('results').update({ status: status }).in('id', ids);
      if (error) throw error;
      toast.success(`Batch ${status.toUpperCase()} successfully!`); setSelectedBatch(null); fetchStats(); fetchPendingResults(); fetchApprovedResults();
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
        setSelectedApprovedBatch({
          ...selectedApprovedBatch,
          results: selectedApprovedBatch.results.filter(r => r.id !== id),
          student_count: selectedApprovedBatch.student_count - 1
        });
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
      fetchApprovedResults(); fetchStats();
      setSelectedApprovedBatch(null);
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

  const isThirdTermSecondaryBatch = (batch: ResultBatch | null) => 
    !!batch && globalSettings.term === '3rd Term' && SECONDARY_CLASSES.includes(batch.class_level);

  const openPendingBatch = (batch: ResultBatch) => setSelectedBatch(batch);
  const openApprovedBatch = (batch: ResultBatch) => setSelectedApprovedBatch(batch);

  const setupChecklist = [
    { label: 'Set the next-term resumption date', done: !!resumptionDate, tab: 'settings' },
    { label: 'Register Secondary teachers', done: stats.teachers > 0, tab: 'reg-staff' },
    { label: 'Register Secondary students', done: stats.students > 0, tab: 'reg-student' },
    { label: stats.pendingResults > 0 ? `Review pending results (${pendingBatches.length} batches)` : 'Review pending results', done: stats.pendingResults === 0, tab: 'approvals' },
    { label: 'Post a school news update', done: updates.length > 0, tab: 'updates' },
  ];
  const setupDone = setupChecklist.filter(i => i.done).length;

  const SidebarContent = () => (
    <div className="h-full flex flex-col text-white">
      <div className="p-8 text-center bg-[#0f172a] border-b border-gray-800">
        <div className="w-24 h-24 mx-auto rounded-full border-[3px] border-blue-500 shadow-xl overflow-hidden bg-gray-800 relative group">
          {principalProfile?.passport_url ? <img src={principalProfile.passport_url} className="w-full h-full object-cover"/> : <span className="flex items-center justify-center h-full text-2xl font-bold text-blue-400">P</span>}
          <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"><Camera className="text-white" size={24} /><input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} disabled={uploading} /></label>
        </div>
        <h3 className="font-bold text-lg mt-3 truncate">{principalProfile?.full_name || 'Principal'}</h3>
        <span className="text-[10px] bg-blue-900/50 text-blue-200 px-3 py-0.5 rounded-full uppercase tracking-wider">Administration</span>
      </div>
      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto custom-scrollbar">
        {[
          { id: 'overview', label: 'Overview', icon: LayoutDashboard }, 
          { id: 'approvals', label: 'Pending Results', icon: FileCheck }, 
          { id: 'manage-results', label: 'Approved Results', icon: Archive }, 
          { id: 'broadsheet', label: 'Master Broadsheet', icon: FileText }, 
          { id: 'promotions', label: 'Promote Students', icon: TrendingUp }, 
          { id: 'reg-student', label: 'Register Student', icon: GraduationCap }, 
          { id: 'reg-staff', label: 'Register Teacher', icon: UserPlus }, 
          { id: 'updates', label: 'News & Events', icon: Megaphone }, 
          { id: 'students', label: 'Secondary Students', icon: Users }, 
          { id: 'teachers', label: 'Secondary Teachers', icon: GraduationCap }, 
          { id: 'settings', label: 'Settings', icon: Settings }
        ].map(item => (
          <button key={item.id} onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all font-medium ${activeTab === item.id ? 'bg-blue-600 text-white shadow-lg translate-x-1' : 'hover:bg-gray-800 text-gray-400'}`}>
            <item.icon size={20} /> {item.label}
            {item.id === 'approvals' && stats.pendingResults > 0 && <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">{pendingBatches.length}</span>}
          </button>
        ))}
      </nav>
      <div className="p-6 bg-gray-900/50 mt-auto"><button onClick={() => { localStorage.clear(); navigate('/'); }} className="w-full py-3 bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white rounded-xl flex items-center justify-center gap-2 font-bold transition-all"><LogOut size={18} /> Logout</button></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans">
      <SEO title="Principal Portal | Citadel" description="Academic Admin" noindex={true} />

      {selectedBatch && (() => {
        const showBreakdown = isThirdTermSecondaryBatch(selectedBatch);
        return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
            <div className="bg-[#1e3a8a] p-6 text-white flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">{selectedBatch.class_level} - {selectedBatch.subject}</h2>
                <p className="text-blue-200 text-sm">{selectedBatch.student_count} Students Submitted{showBreakdown ? ' · 3rd Term Whole-Year Breakdown' : ''}</p>
              </div>
              <button onClick={() => setSelectedBatch(null)} className="text-blue-200 hover:text-white"><XCircle size={28}/></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
              <div className="bg-white border rounded-xl shadow-sm overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-gray-100 text-gray-700 font-bold border-b">
                    <tr>
                      <th className="p-4">Student Name</th>
                      {showBreakdown ? (
                        <>
                          <th className="p-4 text-center bg-blue-50">1st Term</th>
                          <th className="p-4 text-center bg-blue-50">2nd Term</th>
                          <th className="p-4 text-center">3rd Term<br/>1st CA</th>
                          <th className="p-4 text-center">3rd Term<br/>2nd CA</th>
                          <th className="p-4 text-center">3rd Term<br/>Exam</th>
                          <th className="p-4 text-center bg-gray-200">3rd Term<br/>Total</th>
                          <th className="p-4 text-center text-blue-900">Average</th>
                          <th className="p-4 text-center">Grade</th>
                        </>
                      ) : (
                        <>
                          <th className="p-4 text-center">CA (40)</th>
                          <th className="p-4 text-center">Exam (60)</th>
                          <th className="p-4 text-center">Total (100)</th>
                          <th className="p-4 text-center">Grade</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {selectedBatch.results.map((r: any) => {
                      const t1 = Number(r.t1_total) || 0;
                      const t2 = Number(r.t2_total) || 0;
                      const ca1 = Number(r.ca1_score) || 0;
                      const ca2 = Number(r.ca2_score) || 0;
                      const exam = Number(r.exam_score) || 0;
                      const t3Total = ca1 + ca2 + exam;
                      const avg = Number(((t1 + t2 + t3Total) / 3).toFixed(1));
                      const total = Number(r.total_score) || (ca1 + ca2 + exam);
                      return (
                        <tr key={r.id} className="hover:bg-blue-50/40">
                          <td className="p-4 font-semibold text-gray-800">{r.student_name}</td>
                          {showBreakdown ? (
                            <>
                              <td className="p-4 text-center bg-blue-50/40">{t1}</td>
                              <td className="p-4 text-center bg-blue-50/40">{t2}</td>
                              <td className="p-4 text-center">{ca1}</td>
                              <td className="p-4 text-center">{ca2}</td>
                              <td className="p-4 text-center">{exam}</td>
                              <td className="p-4 text-center font-bold bg-gray-100">{t3Total}</td>
                              <td className="p-4 text-center font-bold text-blue-900">{avg}%</td>
                              <td className="p-4 text-center font-bold">{secondaryGrade(avg)}</td>
                            </>
                          ) : (
                            <>
                              <td className="p-4 text-center">{ca1 + ca2}</td>
                              <td className="p-4 text-center">{exam}</td>
                              <td className="p-4 text-center font-bold text-blue-900">{total}</td>
                              <td className="p-4 text-center font-bold">{secondaryGrade(total)}</td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="p-4 bg-white border-t flex justify-end gap-3 shrink-0">
              <button onClick={() => executeBatchAction('reject')} disabled={loading} className="px-5 py-2.5 rounded-xl font-bold bg-red-50 text-red-600 hover:bg-red-100 flex items-center gap-2"><XCircle size={18}/> Reject</button>
              <button onClick={() => executeBatchAction('approve')} disabled={loading} className="px-6 py-2.5 rounded-xl font-bold bg-green-600 text-white hover:bg-green-700 flex items-center gap-2"><CheckCircle size={18}/> Approve Results</button>
            </div>
          </div>
        </div>
        );
      })()}

      {selectedApprovedBatch && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
            <div className="bg-green-700 p-6 text-white flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">{selectedApprovedBatch.class_level} - {selectedApprovedBatch.subject} <span className="bg-white text-green-800 text-xs px-2 py-0.5 rounded-full font-black">APPROVED</span></h2>
                <p className="text-green-100 text-sm">{selectedApprovedBatch.student_count} Results Managed</p>
              </div>
              <button onClick={() => setSelectedApprovedBatch(null)} className="text-green-100 hover:text-white"><XCircle size={28}/></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
              <div className="bg-white border rounded-xl shadow-sm overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-gray-100 text-gray-700 font-bold border-b">
                    <tr>
                      <th className="p-4">Student Name</th>
                      <th className="p-4 text-center">CA</th>
                      <th className="p-4 text-center">Exam</th>
                      <th className="p-4 text-center">Total</th>
                      <th className="p-4 text-center">Grade</th>
                      <th className="p-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {selectedApprovedBatch.results.map((res: any) => {
                      const ca = (Number(res.ca1_score) || 0) + (Number(res.ca2_score) || 0);
                      const exam = Number(res.exam_score) || 0;
                      const total = Number(res.total_score) || (ca + exam);
                      return (
                        <tr key={res.id} className="hover:bg-gray-50">
                          <td className="p-4 font-medium text-gray-900">{res.student_name}</td>
                          <td className="p-4 text-center text-gray-600">{ca}</td>
                          <td className="p-4 text-center text-gray-600">{exam}</td>
                          <td className="p-4 text-center font-bold text-blue-900">{total}</td>
                          <td className="p-4 text-center font-bold">{secondaryGrade(total)}</td>
                          <td className="p-4 text-center">
                            <CitadelHoldButton size="sm" icon={<Trash2 size={14} />} disabled={loading} hint="Press and hold to delete this result" doneLabel="Deleted" onHold={() => deleteSingleResult(res.id)}>Hold</CitadelHoldButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="p-6 bg-red-50 border-t border-red-100 flex justify-between items-center shrink-0">
              <p className="text-xs text-red-400 max-w-sm">Warning: Deleting the batch removes all results permanently.</p>
              <CitadelHoldButton size="lg" holdTime={2000} icon={<Trash2 size={18} />} disabled={loading} hint="Press and hold to delete the entire batch" doneLabel="Batch deleted" onHold={() => deleteBatchResults(selectedApprovedBatch)}>Hold to delete entire batch</CitadelHoldButton>
            </div>
          </div>
        </div>
      )}

      <aside className="hidden lg:block w-72 bg-[#111827] shrink-0"><SidebarContent /></aside>
      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}><SheetContent side="left" className="p-0 w-72 bg-[#111827] border-none"><SidebarContent /></SheetContent></Sheet>

      <main className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden bg-[#111827] text-white p-4 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3"><img src={logo} className="w-8 h-8 rounded-full" alt="Logo" /><span className="font-bold">Citadel Principal</span></div>
          <button onClick={() => setIsMobileMenuOpen(true)}><Menu size={24}/></button>
        </header>

        <div className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full">
          {pageLoading ? (
            <CitadelLoader steps={loadSteps} />
          ) : (
          <>
          {activeTab === 'overview' && (
            <div className="animate-in fade-in space-y-6">
              <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800">Dashboard Overview</h1>
                <button onClick={() => { fetchPendingResults(); fetchApprovedResults(); toast.info("Data refreshed"); }} className="bg-blue-100 text-blue-700 p-2 rounded hover:bg-blue-200 transition-colors flex items-center gap-2 text-sm font-bold">
                  <RefreshCw size={16} /> Refresh
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
                  <h3 className="text-gray-500 font-bold text-sm uppercase">Students (Secondary)</h3>
                  <p className="text-4xl font-bold text-blue-900 mt-2">{stats.students}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
                  <h3 className="text-gray-500 font-bold text-sm uppercase">Teachers (Secondary)</h3>
                  <p className="text-4xl font-bold text-blue-900 mt-2">{stats.teachers}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
                  <h3 className="text-gray-500 font-bold text-sm uppercase">Pending Approvals</h3>
                  <p className="text-4xl font-bold text-orange-500 mt-2">{stats.pendingResults}</p>
                </div>
              </div>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-gray-800">Term Checklist</h3>
                  <span className="text-xs font-bold text-gray-400">{setupDone} of {setupChecklist.length} done</span>
                </div>
                <div className="space-y-1">
                  {setupChecklist.map(item => (
                    <button key={item.label} onClick={() => setActiveTab(item.tab)} className="w-full text-left flex items-center justify-between hover:bg-blue-50/50 rounded-lg px-2 py-2 transition-colors">
                      <CitadelStatus theme="blue" size={20} fontSize={14} status={item.done ? 'done' : 'pending'} label={item.label} strike />
                      {!item.done && <span className="text-xs font-bold text-blue-700">Open →</span>}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'approvals' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800">Result Approvals</h1>
                <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-bold">{pendingBatches.length} Batches Pending</span>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-blue-100 flex items-center relative">
                <Search className="text-gray-400 absolute left-6" size={18} />
                <input type="text" placeholder="Search by class, subject, or teacher..." value={pendingSearch} onChange={e => setPendingSearch(e.target.value)} className="w-full pl-12 p-2 bg-transparent outline-none text-gray-700 font-medium" />
              </div>

              {pendingLoading ? (
                <CitadelLoader block theme="blue" label="Loading pending results…" />
              ) : filteredPendingBatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPendingBatches.map(batch => (
                    <div key={batch.id} onClick={() => openPendingBatch(batch)} className="bg-white border border-gray-200 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors"><FileCheck size={24} /></div>
                        <CitadelStatus theme="blue" color="#c2410c" status="pending" size={16} fontSize={12} label="Pending" />
                      </div>
                      <h3 className="text-lg font-bold text-gray-800">{batch.subject}</h3>
                      <p className="text-sm font-medium text-gray-500 mb-1">{batch.class_level}</p>
                      <div className="text-[10px] bg-gray-100 text-gray-500 px-2 py-1 rounded mt-2 inline-block font-bold tracking-widest uppercase">{globalSettings.term} • {globalSettings.session}</div>
                      <div className="flex items-center gap-3 text-xs text-gray-400 border-t pt-4 mt-4">
                        <User size={14} /> <span className="truncate">{batch.teacher_name}</span>
                        <span className="ml-auto font-bold text-gray-600">{batch.student_count} Students</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-gray-300 text-gray-400">
                  <CheckCircle size={48} className="mx-auto mb-3 opacity-20 text-blue-500"/>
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
                <span className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-xs font-bold">{approvedBatches.length} Batches</span>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-green-100 flex items-center relative">
                <Search className="text-gray-400 absolute left-6" size={18} />
                <input type="text" placeholder="Search by class, subject, or teacher..." value={approvedSearch} onChange={e => setApprovedSearch(e.target.value)} className="w-full pl-12 p-2 bg-transparent outline-none text-gray-700 font-medium" />
              </div>

              {approvedLoading ? (
                <CitadelLoader block theme="blue" label="Loading approved results…" />
              ) : filteredApprovedBatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredApprovedBatches.map(batch => (
                    <div key={batch.id} onClick={() => openApprovedBatch(batch)} className="bg-white border border-gray-200 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-green-300 transition-all cursor-pointer group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center text-green-600 group-hover:bg-green-600 group-hover:text-white transition-colors"><FileCheck size={24} /></div>
                        <CitadelStatus theme="blue" status="done" size={16} fontSize={12} label="Approved" />
                      </div>
                      <h3 className="text-lg font-bold text-gray-800">{batch.subject}</h3>
                      <p className="text-sm font-medium text-gray-500 mb-1">{batch.class_level}</p>
                      <div className="text-[10px] bg-gray-100 text-gray-500 px-2 py-1 rounded mt-2 inline-block font-bold tracking-widest uppercase">{globalSettings.term} • {globalSettings.session}</div>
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

          {activeTab === 'broadsheet' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h1 className="text-2xl font-bold text-gray-800">Master Broadsheet</h1>
                <p className="text-sm text-gray-500">Generate and export cumulative class performance sheets.</p>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Select Class</label>
                  <select value={broadsheetClass} onChange={(e) => setBroadsheetClass(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl font-bold outline-none focus:border-blue-500">
                    <option value="">-- Choose Class --</option>
                    {SECONDARY_CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Select Term</label>
                  <select value={broadsheetTerm} onChange={(e) => setBroadsheetTerm(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl font-bold outline-none focus:border-blue-500">
                    <option value="">-- Choose Term --</option>
                    <option value="1st Term">1st Term</option>
                    <option value="2nd Term">2nd Term</option>
                    <option value="3rd Term">3rd Term</option>
                  </select>
                </div>
                <button onClick={fetchBroadsheet} disabled={loadingBroadsheet} className="w-full py-3 px-6 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-900 transition-colors">
                  {loadingBroadsheet ? "Generating..." : "Generate Broadsheet"}
                </button>
              </div>

              {broadsheetData.length > 0 && (
                <div className="space-y-6 animate-in fade-in">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold text-gray-800">{broadsheetClass} Master Broadsheet ({broadsheetTerm})</h2>
                    <button onClick={downloadBroadsheet} className="px-4 py-2 bg-green-600 text-white rounded-xl font-bold flex items-center gap-2 hover:bg-green-700"><Download size={18}/> Export CSV</button>
                  </div>
                  <div className="bg-white rounded-2xl shadow-sm border p-4 overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap border-collapse">
                      <thead className="bg-[#1e3a8a] text-white">
                        <tr>
                          <th className="p-3 sticky left-0 bg-[#1e3a8a] border border-gray-300">Student Name</th>
                          {broadsheetSubjects.map(sub => <th key={sub} className="p-3 border border-gray-300 text-center">{sub}</th>)}
                          {broadsheetTerm === '3rd Term' ? (
                            <>
                              <th className="p-3 border border-gray-300 text-center">1st Term</th>
                              <th className="p-3 border border-gray-300 text-center">2nd Term</th>
                              <th className="p-3 border border-gray-300 text-center">3rd Term</th>
                            </>
                          ) : (
                            <th className="p-3 border border-gray-300 text-center">Total</th>
                          )}
                          <th className="p-3 border border-gray-300 text-center">Average</th>
                          {JUNIOR_CLASSES.includes(broadsheetClass) && <th className="p-3 border border-gray-300 text-center">Position</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {broadsheetData.map((student, index) => (
                          <tr key={student.id} className="hover:bg-blue-50 transition-colors">
                            <td className="p-3 font-bold text-gray-900 sticky left-0 bg-white border border-gray-300 drop-shadow-[2px_0_2px_rgba(0,0,0,0.02)]">{student.name}</td>
                            {broadsheetSubjects.map(sub => (
                              <td key={sub} className="p-3 text-gray-600 border border-gray-300 text-center font-medium">{student.scores[sub] !== undefined ? student.scores[sub] : <span className="text-gray-300">-</span>}</td>
                            ))}
                            {broadsheetTerm === '3rd Term' ? (
                              <>
                                <td className="p-3 font-bold text-blue-900 bg-blue-50/50 border border-gray-300 text-center">{student.t1Total}</td>
                                <td className="p-3 font-bold text-blue-900 bg-blue-50/50 border border-gray-300 text-center">{student.t2Total}</td>
                                <td className="p-3 font-bold text-blue-900 bg-blue-50/50 border border-gray-300 text-center">{student.term3Total}</td>
                              </>
                            ) : (
                              <td className="p-3 font-bold text-blue-900 bg-blue-50/50 border border-gray-300 text-center">{student.total}</td>
                            )}
                            <td className="p-3 font-bold text-green-700 bg-green-50/50 border border-gray-300 text-center">{student.average}%</td>
                            {JUNIOR_CLASSES.includes(broadsheetClass) && (
                              <td className="p-3 font-bold text-orange-700 bg-orange-50/50 border border-gray-300 text-center">
                                {index + 1}<sup className="text-[10px] ml-0.5 text-gray-500">{index + 1 === 1 ? 'st' : index + 1 === 2 ? 'nd' : index + 1 === 3 ? 'rd' : 'th'}</sup>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="mt-20 flex justify-between px-4 text-sm font-bold text-gray-800">
                      <div className="text-center">
                        <div className="w-40 md:w-56 border-b-2 border-gray-800 mb-2"></div>
                        <p>Class Teacher's Signature</p>
                        <p className="text-xs text-gray-500 font-medium mt-1 uppercase tracking-widest">{formTeacherName}</p>
                      </div>
                      <div className="text-center">
                        <div className="w-40 md:w-56 border-b-2 border-gray-800 mb-2"></div>
                        <p>Principal's Signature</p>
                        <p className="text-xs text-gray-500 font-medium mt-1 uppercase tracking-widest">{principalProfile?.full_name}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'promotions' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">Promote Students</h1>
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-blue-100 max-w-3xl">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-blue-600"><TrendingUp size={24}/></div>
                  <div>
                    <h3 className="font-bold text-gray-800 text-lg">Class Promotion</h3>
                    <p className="text-sm text-gray-500">Select a source class, choose which students to promote, and move them to the next level.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700">From Class</label>
                    <select value={promoFrom} onChange={e => setPromoFrom(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl outline-none focus:border-blue-500">
                      <option value="">Select Class</option>
                      {getClassOptions().map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700">To Class</label>
                    <select value={promoTo} onChange={e => setPromoTo(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl outline-none focus:border-blue-500">
                      <option value="">Select Destination</option>
                      {getClassOptions().map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                {promoFrom && (
                  <div className="mt-6 border rounded-2xl bg-slate-50/80 p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-gray-800">
                          Select Students in {promoFrom} ({selectedPromoStudents.length} / {promoEligibleStudents.length} selected)
                        </h4>
                        <p className="text-xs text-gray-500">Uncheck any student repeating {promoFrom}.</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Search student..."
                            value={promoSearch}
                            onChange={(e) => setPromoSearch(e.target.value)}
                            className="pl-8 pr-3 py-1.5 text-sm border rounded-xl bg-white outline-none focus:border-blue-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSelectAllPromo}
                          className="px-3 py-1.5 text-xs font-bold rounded-xl border bg-white hover:bg-blue-50 text-blue-700 transition-colors whitespace-nowrap"
                        >
                          {filteredPromoStudents.length > 0 && filteredPromoStudents.every(s => selectedPromoStudents.includes(s.id))
                            ? "Deselect All"
                            : "Select All"}
                        </button>
                      </div>
                    </div>

                    {filteredPromoStudents.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-6 bg-white rounded-xl border">
                        No students found in {promoFrom}.
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y bg-white border rounded-xl">
                        {filteredPromoStudents.map((student) => {
                          const isChecked = selectedPromoStudents.includes(student.id);
                          return (
                            <label
                              key={student.id}
                              onClick={() => togglePromoStudent(student.id)}
                              className={`flex items-center justify-between p-3 cursor-pointer transition-colors ${
                                isChecked ? "bg-blue-50/60" : "hover:bg-gray-50"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {}}
                                  className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                                />
                                <div>
                                  <p className="font-semibold text-sm text-gray-800">{student.full_name}</p>
                                  <p className="text-xs text-gray-500">{student.admission_number || "No Admission No."}</p>
                                </div>
                              </div>
                              <span
                                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                  isChecked ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {isChecked ? `→ ${promoTo || "Next Class"}` : "Repeating"}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {promoFrom && promoTo && promoFrom !== promoTo && (
                  <p className="mt-6 text-sm text-gray-600">
                    Review: <strong>{selectedPromoStudents.length}</strong> selected student(s) in <strong>{promoFrom}</strong> will move to <strong>{promoTo}</strong>.
                  </p>
                )}

                {promoProgress.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {promoProgress.map(p => (<div key={p.label}><CitadelStatus theme="blue" status={p.state} label={p.label} /></div>))}
                  </div>
                )}

                <CitadelHoldButton
                  variant="blue" size="lg" className="w-full mt-6" holdTime={2000}
                  icon={<TrendingUp size={18} />}
                  disabled={loading || !promoFrom || !promoTo || selectedPromoStudents.length === 0}
                  hint="Press and hold to confirm the promotion"
                  doneLabel="Promoted"
                  onHold={handlePromotion}
                >
                  Hold to promote selected students ({selectedPromoStudents.length})
                </CitadelHoldButton>
              </div>
            </div>
          )}

          {activeTab === 'reg-staff' && (
            <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-blue-100 max-w-2xl animate-in fade-in">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">Register Secondary Teacher</h2>
              <form onSubmit={handleRegisterStaff} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Full Name</label><input required type="text" value={staffForm.name} onChange={e => setStaffForm({...staffForm, name: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none" placeholder="Mr. Name" /></div>
                  <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Email (Auto)</label><input readOnly value={staffForm.email} className="w-full p-3 bg-gray-100 border rounded-xl text-gray-500 outline-none" /></div>
                  <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Assign Class (Optional)</label><select value={staffForm.assigned_class} onChange={e => setStaffForm({...staffForm, assigned_class: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none"><option value="">Subject Teacher Only</option>{getClassOptions().map(c=><option key={c}>{c}</option>)}</select></div>
                </div>
                <button disabled={loading} type="submit" className="w-full py-4 bg-[#1e3a8a] text-white font-bold rounded-xl shadow-lg hover:bg-blue-900">{loading ? 'Creating...' : 'Register Teacher'}</button>
              </form>
            </div>
          )}

          {activeTab === 'reg-student' && (
            <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-blue-100 max-w-2xl animate-in fade-in">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">Register Secondary Student</h2>
              <form onSubmit={handleRegisterStudent} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Full Name</label><input required type="text" value={studentForm.name} onChange={e => setStudentForm({...studentForm, name: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none" /></div>
                  <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Gender</label><select required value={studentForm.gender} onChange={e => setStudentForm({...studentForm, gender: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none"><option value="">Select</option><option>Male</option><option>Female</option></select></div>
                  <div className="space-y-2"><label className="text-sm font-bold text-gray-700">DOB</label><input required type="date" value={studentForm.dob} onChange={e => setStudentForm({...studentForm, dob: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none" /></div>
                  <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Class</label><select required value={studentForm.class} onChange={e => setStudentForm({...studentForm, class: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none"><option value="">Select</option>{getClassOptions().filter(c=>c!=='Graduated').map(c=><option key={c}>{c}</option>)}</select></div>
                  
                  <div className="space-y-2 md:col-span-2"><label className="text-sm font-bold text-gray-700">Admission Number</label><div className="flex gap-2"><input required type="text" value={studentForm.admission_no} onChange={e => setStudentForm({...studentForm, admission_no: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:ring-2 focus:ring-blue-600 outline-none" placeholder="e.g. CKIS/26/27/001" /><button type="button" onClick={generateAdmissionNo} className="p-3 bg-blue-100 text-blue-700 font-bold rounded-xl whitespace-nowrap hover:bg-blue-200 transition-colors">Auto Gen</button></div></div>
                  
                  <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Parent Phone 1</label><input required type="tel" value={studentForm.parent_phone} onChange={e => setStudentForm({...studentForm, parent_phone: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none" /></div>
                  <div className="space-y-2"><label className="text-sm font-bold text-gray-700">Parent Phone 2</label><input type="tel" value={studentForm.parent_phone_2} onChange={e => setStudentForm({...studentForm, parent_phone_2: e.target.value})} className="w-full p-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none" /></div>
                </div>
                <button disabled={loading} type="submit" className="w-full py-4 bg-[#1e3a8a] text-white font-bold rounded-xl shadow-lg hover:bg-blue-900">{loading ? 'Registering...' : 'Register Student'}</button>
              </form>
            </div>
          )}

          {activeTab === 'updates' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">Manage News & Updates</h1>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100 flex flex-col md:flex-row gap-4 items-end"><div className="w-full"><label className="text-xs font-bold text-gray-400 uppercase">Title</label><input type="text" className="w-full p-3 bg-gray-50 border rounded-xl" placeholder="e.g. Inter-House Sports" value={newUpdate.title} onChange={e => setNewUpdate({...newUpdate, title: e.target.value})} /></div><div className="w-full md:w-48"><label className="text-xs font-bold text-gray-400 uppercase">Category</label><select className="w-full p-3 bg-gray-50 border rounded-xl" value={newUpdate.category} onChange={e => setNewUpdate({...newUpdate, category: e.target.value})}><option>Event</option><option>Holiday</option><option>Admission</option><option>News</option></select></div><div className="w-full md:w-48"><label className="text-xs font-bold text-gray-400 uppercase">Date</label><input type="date" className="w-full p-3 bg-gray-50 border rounded-xl" value={newUpdate.event_date} onChange={e => setNewUpdate({...newUpdate, event_date: e.target.value})} /></div><button onClick={postUpdate} disabled={loading} className="px-6 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 flex items-center gap-2">{loading ? 'Posting...' : <><Plus size={18}/> Post</>}</button></div>
              <div className="bg-white rounded-2xl shadow-sm border border-blue-100 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-blue-50 text-blue-900 border-b border-blue-100"><tr><th className="p-4">Title</th><th className="p-4">Category</th><th className="p-4">Date</th><th className="p-4 text-right">Action</th></tr></thead><tbody className="divide-y divide-blue-50">{updates.map(update => (<tr key={update.id} className="hover:bg-blue-50/50"><td className="p-4 font-bold">{update.title}</td><td className="p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-bold">{update.category}</span></td><td className="p-4 text-gray-500">{new Date(update.event_date).toDateString()}</td><td className="p-4 text-right"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to remove this update" doneLabel="Removed" onHold={() => deleteUpdate(update.id)}>Hold</CitadelHoldButton></td></tr>))}{updates.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-gray-400">No updates posted yet.</td></tr>}</tbody></table></div>
            </div>
          )}

          {activeTab === 'students' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">Secondary Students Database</h1>
              
              <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-blue-100 mb-6">
                <div className="flex-1 relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input type="text" placeholder="Search by student name or admission number..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} className="w-full pl-12 p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none text-gray-700 focus:ring-2 focus:ring-blue-600 transition-all" />
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
                  <div className="hidden lg:flex items-center gap-2 text-gray-400"><Filter size={18} className="text-blue-600" /></div>
                  <select value={studentClassFilter} onChange={e => setStudentClassFilter(e.target.value)} className="w-full sm:w-auto p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-700 outline-none cursor-pointer focus:ring-2 focus:ring-blue-600">
                    <option value="All">All Classes</option>
                    {getClassOptions().filter(c=>!c.includes('Graduated')).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-blue-100 overflow-x-auto">
                <table className="w-full text-left text-sm"><thead className="bg-[#1e3a8a] text-white"><tr><th className="p-4">Student</th><th className="p-4">Class</th><th className="p-4">Admission No</th><th className="p-4">Date of Birth</th><th className="p-4">Parent Phone</th><th className="p-4">Action</th></tr></thead>
                  <tbody className="divide-y divide-blue-50">
                    {filteredStudents.map(s => (
                      <tr key={s.id} className="hover:bg-blue-50/50">
                        <td className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-blue-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">{s.passport_url ? <img src={s.passport_url} className="w-full h-full object-cover"/> : <span className="font-bold text-blue-700">{s.full_name[0]}</span>}</div><span className="font-bold text-gray-900">{s.full_name}</span></td>
                        <td className="p-4">{s.current_class}</td><td className="p-4 font-mono text-sm">{s.admission_number}</td><td className="p-4">{s.dob || 'N/A'}</td><td className="p-4">{s.parent_phone}</td>
                        <td className="p-4"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to delete this student" doneLabel="Deleted" onHold={() => deleteStudent(s.id)}>Hold</CitadelHoldButton></td>
                      </tr>
                    ))}
                    {filteredStudents.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-gray-400">No students found.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'teachers' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">Secondary Teachers Database</h1>
              <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-blue-100 mb-6">
                <div className="flex-1 relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} /><input type="text" placeholder="Search teacher by name or email..." value={teacherSearch} onChange={e => setTeacherSearch(e.target.value)} className="w-full pl-10 p-2 bg-gray-50 border rounded-xl outline-none focus:ring-2 focus:ring-blue-600" /></div>
              </div>
              <div className="bg-white rounded-2xl shadow-sm border border-blue-100 overflow-x-auto"><table className="w-full text-left text-sm "><thead className="bg-[#1e3a8a] text-white"><tr><th className="p-4">Name</th><th className="p-4">Role</th><th className="p-4">Assigned Class</th><th className="p-4">Email</th><th className="p-4">Action</th></tr></thead><tbody className="divide-y divide-blue-50">{filteredTeachers.map(t => (<tr key={t.id} className="hover:bg-blue-50/50 transition-colors"><td className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-blue-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">{t.passport_url ? <img src={t.passport_url} className="w-full h-full object-cover"/> : <span className="font-bold text-blue-700">{t.full_name[0]}</span>}</div><span className="font-bold text-gray-900">{t.full_name}</span></td><td className="p-4"><span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-bold uppercase tracking-wider">{t.role}</span></td><td className="p-4"><span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-bold">{t.assigned_class ? `${t.assigned_class}` : `Subject Teacher`}</span></td><td className="p-4 text-gray-600">{t.email}</td><td className="p-4"><CitadelHoldButton size="sm" icon={<Trash2 size={14} />} hint="Press and hold to delete this teacher" doneLabel="Deleted" onHold={() => deleteStaff(t.id)}>Hold</CitadelHoldButton></td></tr>))}{filteredTeachers.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-gray-400">No secondary teachers found.</td></tr>}</tbody></table></div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6 animate-in fade-in">
              <h1 className="text-2xl font-bold text-gray-800">School Configuration</h1>
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-blue-100 max-w-2xl">
                <div className="mb-10 pb-10 border-b border-gray-100">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600"><FileText size={20}/></div>
                    <div><h3 className="font-bold text-gray-800">Current Academic Term</h3><p className="text-xs text-gray-500">This dictates where new results are uploaded to.</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Active Session</label><div className="text-lg font-bold text-blue-900">{globalSettings.session || 'Not Set'}</div></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Active Term</label><div className="text-lg font-bold text-blue-900">{globalSettings.term || 'Not Set'}</div></div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Update Session</label>
                      <input type="text" value={newGlobalSession} onChange={(e) => setNewGlobalSession(e.target.value)} placeholder="e.g. 2025/2026" className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none" />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Update Term</label>
                      <select value={newGlobalTerm} onChange={(e) => setNewGlobalTerm(e.target.value)} className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none">
                        <option>1st Term</option><option>2nd Term</option><option>3rd Term</option>
                      </select>
                    </div>
                    <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center gap-3"><CitadelHoldButton variant="blue" size="md" className="w-full sm:w-auto" holdTime={1200} disabled={loading} hint="Press and hold to change the term & session" doneLabel="Updated" onHold={updateGlobalSettings}>Hold to update term & session</CitadelHoldButton><InlineStatus state={termStatus.status} theme="blue" labels={{ running: "Updating…", done: "Term & session updated", failed: "Update failed" }} /></div>
                  </div>
                </div>

                <div className="flex items-center gap-3 mb-6"><div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600"><Calendar size={20}/></div><div><h3 className="font-bold text-gray-800">Resumption Date</h3><p className="text-xs text-gray-500">Appears on Student Report Cards.</p></div></div>
                <div className="space-y-4"><div><label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Current Setting</label><div className="text-lg font-bold text-blue-900">{resumptionDate || 'Not Set'}</div></div><div className="pt-4 border-t border-gray-100"><label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Update Date</label><div className="flex gap-4"><input type="text" placeholder="e.g. January 12th, 2026" className="flex-1 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none" value={newResumptionDate} onChange={(e) => setNewResumptionDate(e.target.value)} /><button onClick={updateResumptionDate} disabled={loading} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-700 transition-all disabled:opacity-50">{loading ? 'Saving...' : 'Save'}</button><InlineStatus state={resumeStatus.status} theme="blue" labels={{ running: "Saving…", done: "Date saved", failed: "Not saved" }} /></div></div></div>
              </div>
            </div>
          )}
          </>
          )}
        </div>
      </main>
    </div>
  );
};

export default PrincipalDashboard;