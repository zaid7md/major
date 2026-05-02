"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import axios from "axios";
import { useAuth } from "@/components/auth-provider";

// TypeScript Interfaces
interface Student {
  sap: number;
  firstName: string;
  lastName: string;
  email: string;
}

interface Question {
  id: number;
  title: string;
  score: number;
}

interface CodeSubmission {
  id: number;
  createdAt: string;
  updatedAt: string;
  sessionId: number;
  studentId: number;
  questionId: number;
  code: string;
  language: string;
  output: string | null;
  error: string | null;
  isSuccessful: boolean;
  score: number;
  student: Student;
  question: Question;
}

interface SessionData {
  id: number;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  totalScore: number;
  isActive: boolean;
  questions: Question[];
}

interface StudentSubmissionSummary {
  student: Student;
  submissions: CodeSubmission[];
  totalScore: number;
  maxPossibleScore: number;
  questionsAttempted: number;
  totalQuestions: number;
  completionRate: number;
}

export default function SessionSubmissionsPage({
  params,
}: {
  params: Promise<{ classroomId: string; sessionId: string }>;
}) {
  const { user } = useAuth();
  const { classroomId, sessionId } = React.use(params);
  
  const [session, setSession] = useState<SessionData | null>(null);
  const [submissions, setSubmissions] = useState<CodeSubmission[]>([]);
  const [studentSubmissions, setStudentSubmissions] = useState<StudentSubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedStudent, setExpandedStudent] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("score-desc");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchSessionSubmissions = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("access_token");

      if (!token) window.location.href = "/";

      const response = await axios.get(
        `http://localhost:3001/faculty/session/${sessionId}/submissions`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSession(response.data.session);
      setSubmissions(response.data.submissions);
      processStudentSubmissions(response.data.submissions, response.data.session.questions);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching submissions:", error);
      setLoading(false);
    }
  };

  const processStudentSubmissions = (subs: CodeSubmission[], questions: Question[]) => {
    const studentMap = new Map<number, StudentSubmissionSummary>();

    subs.forEach((sub) => {
      if (!studentMap.has(sub.studentId)) {
        studentMap.set(sub.studentId, {
          student: sub.student,
          submissions: [],
          totalScore: 0,
          maxPossibleScore: questions.reduce((sum, q) => sum + q.score, 0),
          questionsAttempted: 0,
          totalQuestions: questions.length,
          completionRate: 0,
        });
      }

      const studentData = studentMap.get(sub.studentId)!;
      studentData.submissions.push(sub);
      studentData.totalScore += sub.score;
      studentData.questionsAttempted = studentData.submissions.length;
      studentData.completionRate = (studentData.questionsAttempted / studentData.totalQuestions) * 100;
    });

    setStudentSubmissions(Array.from(studentMap.values()));
  };

  useEffect(() => {
    fetchSessionSubmissions();
  }, [sessionId]);

  const toggleStudentExpand = (studentId: number) => {
    setExpandedStudent(expandedStudent === studentId ? null : studentId);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  const getFilteredAndSortedSubmissions = () => {
    let filtered = [...studentSubmissions];

    // Apply search filter
    if (searchQuery) {
      filtered = filtered.filter(
        (s) =>
          s.student.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.student.lastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.student.sap.toString().includes(searchQuery)
      );
    }

    // Apply status filter
    if (filterStatus === "completed") {
      filtered = filtered.filter((s) => s.completionRate === 100);
    } else if (filterStatus === "in-progress") {
      filtered = filtered.filter((s) => s.completionRate > 0 && s.completionRate < 100);
    } else if (filterStatus === "not-started") {
      filtered = filtered.filter((s) => s.completionRate === 0);
    }

    // Apply sorting
    if (sortBy === "score-desc") {
      filtered.sort((a, b) => b.totalScore - a.totalScore);
    } else if (sortBy === "score-asc") {
      filtered.sort((a, b) => a.totalScore - b.totalScore);
    } else if (sortBy === "completion-desc") {
      filtered.sort((a, b) => b.completionRate - a.completionRate);
    } else if (sortBy === "name-asc") {
      filtered.sort((a, b) =>
        `${a.student.firstName} ${a.student.lastName}`.localeCompare(
          `${b.student.firstName} ${b.student.lastName}`
        )
      );
    }

    return filtered;
  };

  const calculateStatistics = () => {
    if (studentSubmissions.length === 0) {
      return {
        totalStudents: 0,
        averageScore: 0,
        averageCompletion: 0,
        totalQuestions: session?.questions.length || 0,
      };
    }

    const totalScore = studentSubmissions.reduce((sum, s) => sum + s.totalScore, 0);
    const totalCompletion = studentSubmissions.reduce((sum, s) => sum + s.completionRate, 0);

    return {
      totalStudents: studentSubmissions.length,
      averageScore: totalScore / studentSubmissions.length,
      averageCompletion: totalCompletion / studentSubmissions.length,
      totalQuestions: session?.questions.length || 0,
    };
  };

  const stats = calculateStatistics();
  const filteredSubmissions = getFilteredAndSortedSubmissions();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading submissions...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 dark:text-gray-400">Session not found</p>
          <Link
            href={`/faculty/classroom/${classroomId}`}
            className="mt-4 inline-block text-blue-600 hover:text-blue-700"
          >
            Back to Classroom
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center gap-2 mb-2">
            <Link
              href={`/faculty/classroom/${classroomId}`}
              className="text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
            </Link>
            <div className="bg-blue-600 text-white p-2 rounded-lg text-xl font-bold">
              X
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {session.title} - Submissions
            </h1>
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
            <div className="flex items-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 mr-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              {formatDate(session.startTime)}
            </div>
            {session.isActive && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                Active
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                  Total Students
                </p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {stats.totalStudents}
                </p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-full">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-blue-600 dark:text-blue-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                  />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                  Average Score
                </p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {stats.averageScore.toFixed(1)}
                </p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900 rounded-full">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-green-600 dark:text-green-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"
                  />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                  Avg Completion
                </p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {stats.averageCompletion.toFixed(1)}%
                </p>
              </div>
              <div className="p-3 bg-yellow-100 dark:bg-yellow-900 rounded-full">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-yellow-600 dark:text-yellow-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 00-2-2m0 0h6m-6 0a2 2 0 012-2h2a2 2 0 012 2m0 0a2 2 0 002 2h2a2 2 0 002-2V9a2 2 0 00-2-2h-2a2 2 0 00-2 2v10z"
                  />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                  Total Questions
                </p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {stats.totalQuestions}
                </p>
              </div>
              <div className="p-3 bg-purple-100 dark:bg-purple-900 rounded-full">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 text-purple-600 dark:text-purple-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Search */}
            <div>
              <label htmlFor="search" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Search Students
              </label>
              <input
                type="text"
                id="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name or SAP ID..."
                className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Filter */}
            <div>
              <label htmlFor="filter" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Filter by Status
              </label>
              <select
                id="filter"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Students</option>
                <option value="completed">Completed (100%)</option>
                <option value="in-progress">In Progress</option>
                <option value="not-started">Not Started</option>
              </select>
            </div>

            {/* Sort */}
            <div>
              <label htmlFor="sort" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Sort By
              </label>
              <select
                id="sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="score-desc">Score (High to Low)</option>
                <option value="score-asc">Score (Low to High)</option>
                <option value="completion-desc">Completion %</option>
                <option value="name-asc">Name (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Student Submissions Table */}
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              Student Submissions ({filteredSubmissions.length})
            </h3>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-gray-600 dark:text-gray-400">No submissions found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredSubmissions.map((studentSub) => (
                <div key={studentSub.student.sap} className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <h4 className="text-lg font-medium text-gray-900 dark:text-white">
                          {studentSub.student.firstName} {studentSub.student.lastName}
                        </h4>
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          SAP: {studentSub.student.sap}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400">
                        <div>
                          <span className="font-medium">Score:</span> {studentSub.totalScore}/{studentSub.maxPossibleScore}
                        </div>
                        <div>
                          <span className="font-medium">Questions:</span> {studentSub.questionsAttempted}/{studentSub.totalQuestions}
                        </div>
                        <div>
                          <span className="font-medium">Completion:</span> {studentSub.completionRate.toFixed(0)}%
                        </div>
                      </div>
                      {/* Progress Bar */}
                      <div className="mt-3 w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${studentSub.completionRate}%` }}
                        ></div>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleStudentExpand(studentSub.student.sap)}
                      className="ml-4 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className={`h-6 w-6 transition-transform ${
                          expandedStudent === studentSub.student.sap ? 'transform rotate-180' : ''
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                  </div>

                  {/* Expanded Submission Details */}
                  {expandedStudent === studentSub.student.sap && (
                    <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                      <h5 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                        Question-wise Submissions
                      </h5>
                      {studentSub.submissions.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          No submissions yet
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {studentSub.submissions.map((sub) => (
                            <div
                              key={sub.id}
                              className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg"
                            >
                              <div className="flex justify-between items-start">
                                <div className="flex-1">
                                  <h6 className="font-medium text-gray-900 dark:text-white">
                                    {sub.question.title}
                                  </h6>
                                  <div className="mt-2 flex gap-4 text-xs text-gray-500 dark:text-gray-400">
                                    <span>
                                      Score: {sub.score}/{sub.question.score}
                                    </span>
                                    <span>Language: {sub.language}</span>
                                    <span>
                                      Status: {sub.isSuccessful ? '✅ Passed' : '❌ Failed'}
                                    </span>
                                    <span>
                                      Submitted: {formatTime(sub.createdAt)}
                                    </span>
                                  </div>
                                  {sub.error && (
                                    <div className="mt-2 p-2 bg-red-50 dark:bg-red-900/20 rounded text-xs text-red-600 dark:text-red-400">
                                      <span className="font-medium">Error:</span> {sub.error}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
