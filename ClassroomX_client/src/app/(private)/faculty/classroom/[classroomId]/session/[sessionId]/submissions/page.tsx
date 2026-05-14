"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import axios from "axios";
import Editor from "@monaco-editor/react";

interface Student { sap: number; firstName: string; lastName: string; email: string }
interface Question { id: number; title: string; score: number }
interface CodeSubmission {
  id: number; createdAt: string; sessionId: number; studentId: number; questionId: number;
  code: string; language: string; output: string | null; error: string | null;
  isSuccessful: boolean; score: number; student: Student; question: Question;
}
interface SessionData {
  id: number; title: string; description: string; startTime: string;
  endTime: string; totalScore: number; isActive: boolean; questions: Question[];
}
interface StudentSummary {
  student: Student; submissions: CodeSubmission[]; totalScore: number;
  maxPossibleScore: number; questionsAttempted: number; totalQuestions: number; completionRate: number;
  hasSubmitted: boolean;
}
interface ProctorEntry { timestamp: string; content: string | null }
interface ProctorEvent { type: string; entries: ProctorEntry[] }
interface ProctorStudentLog {
  sap: number; firstName: string; lastName: string;
  totalViolations: number; events: ProctorEvent[];
}

const EVENT_META: Record<string, { label: string; color: string }> = {
  TAB_SWITCH:  { label: "Tab Switch",   color: "bg-red-100 text-red-700" },
  COPY:        { label: "Copy",         color: "bg-amber-100 text-amber-700" },
  PASTE:       { label: "Paste",        color: "bg-orange-100 text-orange-700" },
  CUT:         { label: "Cut",          color: "bg-yellow-100 text-yellow-700" },
  WINDOW_BLUR: { label: "Window Blur",  color: "bg-rose-100 text-rose-700" },
};

export default function SessionSubmissionsPage({ params }: { params: Promise<{ classroomId: string; sessionId: string }> }) {
  const { classroomId, sessionId } = React.use(params);
  const [session, setSession] = useState<SessionData | null>(null);
  const [studentSubs, setStudentSubs] = useState<StudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedStudent, setExpandedStudent] = useState<number | null>(null);
  const [expandedCode, setExpandedCode] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState("score-desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [proctorLogs, setProctorLogs] = useState<ProctorStudentLog[]>([]);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem("access_token");
      if (!token) { window.location.href = "/auth/signin"; return; }
      const [subsRes, proctorRes] = await Promise.all([
        axios.get(`http://localhost:3001/faculty/session/${sessionId}/submissions`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`http://localhost:3001/faculty/session/${sessionId}/proctor-logs`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setSession(subsRes.data.session);
      processStudents(subsRes.data.submissions, subsRes.data.session.questions, subsRes.data.allStudents ?? []);
      setProctorLogs(proctorRes.data);
    } catch (e) { console.log(e); }
    finally { setLoading(false); }
  };

  const processStudents = (subs: CodeSubmission[], questions: Question[], allStudents: Student[]) => {
    const maxPossibleScore = questions.reduce((s, q) => s + q.score, 0);
    const map = new Map<number, StudentSummary>();

    // Seed map with all enrolled students (no submissions yet)
    allStudents.forEach(student => {
      map.set(student.sap, {
        student, submissions: [], totalScore: 0,
        maxPossibleScore, questionsAttempted: 0,
        totalQuestions: questions.length, completionRate: 0, hasSubmitted: false,
      });
    });

    // Overlay actual submissions
    subs.forEach(sub => {
      if (!map.has(sub.studentId)) {
        map.set(sub.studentId, {
          student: sub.student, submissions: [], totalScore: 0,
          maxPossibleScore, questionsAttempted: 0,
          totalQuestions: questions.length, completionRate: 0, hasSubmitted: true,
        });
      }
      const d = map.get(sub.studentId)!;
      d.hasSubmitted = true;
      d.submissions.push(sub);
      d.totalScore += sub.score;
      d.questionsAttempted = d.submissions.length;
      d.completionRate = (d.questionsAttempted / d.totalQuestions) * 100;
    });
    setStudentSubs(Array.from(map.values()));
  };

  useEffect(() => { fetchData(); }, [sessionId]);

  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const fmtTime = (d: string) => new Date(d).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  const filtered = () => {
    let list = [...studentSubs];
    if (searchQuery) list = list.filter(s =>
      `${s.student.firstName} ${s.student.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.student.sap.toString().includes(searchQuery)
    );
    if (filterStatus === "completed") list = list.filter(s => s.completionRate === 100);
    else if (filterStatus === "in-progress") list = list.filter(s => s.completionRate > 0 && s.completionRate < 100);
    else if (filterStatus === "not-started") list = list.filter(s => s.completionRate === 0);
    if (sortBy === "score-desc") list.sort((a, b) => b.totalScore - a.totalScore);
    else if (sortBy === "score-asc") list.sort((a, b) => a.totalScore - b.totalScore);
    else if (sortBy === "completion-desc") list.sort((a, b) => b.completionRate - a.completionRate);
    else if (sortBy === "name-asc") list.sort((a, b) => `${a.student.firstName} ${a.student.lastName}`.localeCompare(`${b.student.firstName} ${b.student.lastName}`));
    return list;
  };

  const stats = {
    total: studentSubs.length,
    avg: studentSubs.length ? studentSubs.reduce((s, x) => s + x.totalScore, 0) / studentSubs.length : 0,
    avgCompletion: studentSubs.length ? studentSubs.reduce((s, x) => s + x.completionRate, 0) / studentSubs.length : 0,
    questions: session?.questions.length || 0,
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="animate-spin h-8 w-8 border-4 border-indigo-600 border-t-transparent rounded-full" />
    </div>
  );

  if (!session) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
      <p className="text-gray-500">Session not found</p>
      <Link href={`/faculty/classroom/${classroomId}`} className="text-indigo-600 hover:underline text-sm">Back to Classroom</Link>
    </div>
  );

  const rows = filtered();

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-indigo-700 text-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-4">
          <Link href={`/faculty/classroom/${classroomId}`}
            className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 transition-colors">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </Link>
          <div className="bg-white text-indigo-700 w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm">ACL</div>
          <div>
            <h1 className="text-xl font-bold leading-none">{session.title}</h1>
            <div className="flex items-center gap-3 mt-0.5">
              <p className="text-indigo-300 text-xs">{fmt(session.startTime)}</p>
              {session.isActive && (
                <span className="flex items-center gap-1 text-xs bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                  Active
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="bg-indigo-700 pb-12" />

      <div className="max-w-7xl mx-auto px-6 -mt-8 pb-12 space-y-5">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-slide-up">
          {[
            { label: "Students", value: stats.total, color: "text-indigo-600 bg-indigo-50", icon: "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" },
            { label: "Avg Score", value: stats.avg.toFixed(1), color: "text-emerald-600 bg-emerald-50", icon: "M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" },
            { label: "Avg Completion", value: `${stats.avgCompletion.toFixed(0)}%`, color: "text-amber-600 bg-amber-50", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
            { label: "Questions", value: stats.questions, color: "text-violet-600 bg-violet-50", icon: "M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover-lift">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-500 font-medium">{s.label}</span>
                <div className={`p-2 rounded-lg ${s.color}`}>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={s.icon} />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 animate-slide-up delay-75">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Search</label>
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Name or SAP ID..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Status</label>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option value="all">All Students</option>
                <option value="completed">Completed (100%)</option>
                <option value="in-progress">In Progress</option>
                <option value="not-started">Not Started</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Sort By</label>
              <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option value="score-desc">Score (High → Low)</option>
                <option value="score-asc">Score (Low → High)</option>
                <option value="completion-desc">Questions Attempted</option>
                <option value="name-asc">Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden animate-slide-up delay-150">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Student Submissions</h3>
            <span className="text-sm text-gray-400">{rows.length} student{rows.length !== 1 ? "s" : ""}</span>
          </div>

          {rows.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                <svg className="h-6 w-6 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <p className="text-gray-400 text-sm">No submissions found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {rows.map((s, i) => {
                const plog = proctorLogs.find(l => l.sap === s.student.sap);
                const violations = plog?.totalViolations ?? 0;
                const riskLevel = violations >= 10 ? "high" : violations >= 4 ? "medium" : violations > 0 ? "low" : null;
                const riskStyle = { high: "bg-red-100 text-red-700", medium: "bg-amber-100 text-amber-700", low: "bg-yellow-100 text-yellow-700" };
                const canExpand = s.hasSubmitted || violations > 0;
                return (
                <div key={s.student.sap} className="animate-slide-up" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="px-6 py-4 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="w-9 h-9 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center text-sm font-bold shrink-0">
                          {s.student.firstName[0]}{s.student.lastName[0]}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-3 mb-1 flex-wrap">
                            <h4 className="font-semibold text-gray-900 text-sm">{s.student.firstName} {s.student.lastName}</h4>
                            <span className="text-xs text-gray-400">SAP {s.student.sap}</span>
                            {!s.hasSubmitted && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-400">Not submitted</span>
                            )}
                            {riskLevel && (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${riskStyle[riskLevel]}`}>
                                <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                                {violations} violation{violations !== 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-xs text-gray-500 mb-2">
                            {s.hasSubmitted ? (
                              <>
                                <span className={`font-bold text-sm ${
                                  s.maxPossibleScore > 0 && (s.totalScore / s.maxPossibleScore) >= 0.75 ? "text-emerald-600" :
                                  s.maxPossibleScore > 0 && (s.totalScore / s.maxPossibleScore) >= 0.4 ? "text-amber-600" : "text-red-500"
                                }`}>{s.totalScore}<span className="text-gray-400 font-normal">/{s.maxPossibleScore}</span></span>
                                <span>Questions: <strong className="text-gray-800">{s.questionsAttempted}/{s.totalQuestions}</strong></span>
                                <span className="text-gray-400">
                                  {s.maxPossibleScore > 0 ? ((s.totalScore / s.maxPossibleScore) * 100).toFixed(0) : 0}% marks
                                </span>
                              </>
                            ) : (
                              <span className="text-gray-400 italic">No submissions yet</span>
                            )}
                          </div>
                          {/* Score progress bar */}
                          {(() => { const pct = s.maxPossibleScore > 0 ? (s.totalScore / s.maxPossibleScore) * 100 : 0; return (
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full max-w-xs">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${
                                pct >= 75 ? "bg-emerald-500" : pct >= 40 ? "bg-amber-400" : pct > 0 ? "bg-red-400" : "bg-gray-200"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>); })()}
                        </div>
                      </div>
                      <button onClick={() => { if (canExpand) setExpandedStudent(expandedStudent === s.student.sap ? null : s.student.sap); }}
                        className={`ml-4 p-1.5 rounded-lg transition-all shrink-0 ${canExpand ? "text-gray-400 hover:text-indigo-600 hover:bg-indigo-50" : "text-gray-200 cursor-default"}`}>
                        <svg className={`h-4 w-4 transition-transform duration-300 ${expandedStudent === s.student.sap ? "rotate-180" : ""}`}
                          fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {expandedStudent === s.student.sap && (
                    <div className="px-6 pb-5 animate-expand-down space-y-4">
                      {/* Submissions */}
                      {s.submissions.length > 0 && (
                        <div className="border-t border-gray-100 pt-4 space-y-2">
                          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Submissions</p>
                          {s.submissions.map(sub => (
                            <div key={sub.id} className="bg-slate-50 rounded-xl p-4 border border-gray-100">
                              <div className="flex items-start justify-between">
                                <div>
                                  <h5 className="text-sm font-semibold text-gray-800">{sub.question.title}</h5>
                                  <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                                    <span className={`font-medium ${sub.isSuccessful ? "text-emerald-600" : "text-red-500"}`}>
                                      {sub.isSuccessful ? "✓ Passed" : "✗ Failed"}
                                    </span>
                                    <span>Score: {sub.score}/{sub.question.score}</span>
                                    <span>{sub.language}</span>
                                    <span>Submitted {fmtTime(sub.createdAt)}</span>
                                  </div>
                                  {sub.error && (
                                    <div className="mt-2 text-xs text-red-600 bg-red-50 border border-red-100 p-2 rounded-lg">{sub.error}</div>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${sub.isSuccessful ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                                    {sub.score} pts
                                  </span>
                                  {sub.language !== "mcq" && sub.code && (
                                    <button onClick={() => setExpandedCode(expandedCode === sub.id ? null : sub.id)}
                                      className="text-xs px-2.5 py-1 rounded-full border border-indigo-200 text-indigo-600 hover:bg-indigo-50 transition-colors">
                                      {expandedCode === sub.id ? "Hide code" : "View code"}
                                    </button>
                                  )}
                                </div>
                              </div>
                              {expandedCode === sub.id && sub.code && (
                                <div className="mt-3 rounded-lg overflow-hidden border border-gray-200">
                                  <Editor height="240px"
                                    language={sub.language === "python" ? "python" : sub.language === "c" ? "c" : "javascript"}
                                    value={sub.code} theme="vs-dark"
                                    options={{ readOnly: true, minimap: { enabled: false }, fontSize: 12, scrollBeyondLastLine: false, lineNumbers: "on" }} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Proctoring */}
                      {plog && plog.totalViolations > 0 && (
                        <div className="border-t border-gray-100 pt-4 overflow-hidden">
                          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Proctoring Activity</p>
                          <div className="space-y-2">
                            {plog.events.map(ev => (
                              <div key={ev.type} className="bg-white rounded-xl border border-gray-100 p-3 overflow-hidden">
                                <div className="flex items-center gap-2 mb-2">
                                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${EVENT_META[ev.type]?.color ?? "bg-gray-100 text-gray-600"}`}>
                                    {EVENT_META[ev.type]?.label ?? ev.type}
                                  </span>
                                  <span className="text-xs text-gray-400">{ev.entries.length}×</span>
                                </div>
                                <div className="space-y-2">
                                  {ev.entries.map((entry, ei) => (
                                    <div key={ei} className="overflow-hidden">
                                      <span className="block text-[11px] font-mono text-gray-400 mb-1">
                                        {new Date(entry.timestamp).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                                      </span>
                                      {entry.content && (
                                        <div className="rounded-lg border border-amber-100 bg-amber-50 overflow-hidden">
                                          <pre className="text-[11px] font-mono text-amber-900 px-3 py-2 whitespace-pre-wrap break-words overflow-x-hidden max-h-28 overflow-y-auto">
                                            {entry.content}
                                          </pre>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );})}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
