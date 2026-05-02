"use client";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import Editor from "@monaco-editor/react";
import { useAuth } from "@/components/auth-provider";

// TypeScript Interfaces
interface Submission {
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
  question: {
    id: number;
    title: string;
    description: string;
    score: number;
  };
}

interface SessionWithSubmissions {
  id: number;
  classroomId: number;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
  totalScore: number;
  submissions: Submission[];
}

export default function SubmissionViewPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const sessionId = React.use(params).sessionId;
  
  const [session, setSession] = useState<SessionWithSubmissions | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentSubmissionIndex, setCurrentSubmissionIndex] = useState(0);

  // Fetch session with submissions
  const fetchSessionSubmissions = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("access_token");
      if (!token) {
        router.push("/auth/signin");
        return;
      }

      // Fetch from the course endpoint which includes submissions
      const response = await axios.get(
        `http://localhost:3001/student/session/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      setSession(response.data);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching submissions:", error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessionSubmissions();
  }, [sessionId]);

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

  if (!session || !session.submissions || session.submissions.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 dark:text-gray-400">No submissions found</p>
          <Link 
            href={`/student/course/${session?.classroomId || ''}`}
            className="mt-4 inline-block text-blue-600 hover:text-blue-700"
          >
            Back to Course
          </Link>
        </div>
      </div>
    );
  }

  const currentSubmission = session.submissions[currentSubmissionIndex];
  const totalScore = session.submissions.reduce((sum, sub) => sum + sub.score, 0);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Link
              href={`/student/course/${session.classroomId}`}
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
            <div className="bg-purple-600 text-white p-2 rounded-lg text-xl font-bold">
              X
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {session.title} - Submission View
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Score</p>
              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {totalScore} / {session.totalScore}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Submission Navigation */}
        {session.submissions.length > 1 && (
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 mb-6">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
              Submissions ({session.submissions.length})
            </h3>
            <div className="flex gap-2 overflow-x-auto">
              {session.submissions.map((sub, idx) => (
                <button
                  key={sub.id}
                  onClick={() => setCurrentSubmissionIndex(idx)}
                  className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                    idx === currentSubmissionIndex
                      ? "bg-purple-600 text-white"
                      : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                  }`}
                >
                  {sub.question.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Submission Details */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Question and Score Info */}
          <div className="lg:col-span-1 space-y-6">
            {/* Score Card */}
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Submission Score
              </h3>
              <div className="text-center py-4">
                <div className={`text-5xl font-bold ${
                  currentSubmission.isSuccessful 
                    ? 'text-green-600 dark:text-green-400' 
                    : 'text-red-600 dark:text-red-400'
                }`}>
                  {currentSubmission.score}
                </div>
                <div className="text-gray-600 dark:text-gray-400 mt-2">
                  out of {currentSubmission.question.score}
                </div>
                <div className={`mt-4 inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  currentSubmission.isSuccessful
                    ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                    : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                }`}>
                  {currentSubmission.isSuccessful ? 'Successful' : 'Failed'}
                </div>
              </div>
            </div>

            {/* Question Info */}
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Question Details
              </h3>
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Question</p>
                  <p className="text-base font-medium text-gray-900 dark:text-white">
                    {currentSubmission.question.title}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Description</p>
                  <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                    {currentSubmission.question.description}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Language</p>
                  <p className="text-base font-medium text-gray-900 dark:text-white capitalize">
                    {currentSubmission.language}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Submitted At</p>
                  <p className="text-base font-medium text-gray-900 dark:text-white">
                    {formatDate(currentSubmission.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            {/* Output/Error Info */}
            {(currentSubmission.output || currentSubmission.error) && (
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Execution Result
                </h3>
                {currentSubmission.output && (
                  <div className="mb-4">
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">Output</p>
                    <pre className="bg-gray-50 dark:bg-gray-900 p-4 rounded text-sm text-gray-800 dark:text-gray-200 overflow-x-auto">
                      {currentSubmission.output}
                    </pre>
                  </div>
                )}
                {currentSubmission.error && (
                  <div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">Error</p>
                    <pre className="bg-red-50 dark:bg-red-900/20 p-4 rounded text-sm text-red-800 dark:text-red-200 overflow-x-auto">
                      {currentSubmission.error}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column - Code Display */}
          <div className="lg:col-span-2">
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
              <div className="bg-gray-800 px-6 py-4 border-b border-gray-700">
                <h3 className="text-lg font-semibold text-white">
                  Submitted Code
                </h3>
                <p className="text-sm text-gray-400 mt-1">
                  Read-only view of your submitted solution
                </p>
              </div>
              <div className="h-[600px]">
                <Editor
                  height="100%"
                  language={currentSubmission.language === 'c' ? 'c' : currentSubmission.language}
                  value={currentSubmission.code}
                  theme="vs-dark"
                  options={{
                    readOnly: true,
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 2,
                    wordWrap: 'on',
                    domReadOnly: true,
                    renderValidationDecorations: 'off',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
