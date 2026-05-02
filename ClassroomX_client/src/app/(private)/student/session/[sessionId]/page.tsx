"use client";
import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import Editor from "@monaco-editor/react";
import Split from "react-split";
import { useAuth } from "@/components/auth-provider";

// TypeScript Interfaces
interface TestCase {
  id: number;
  questionId: number;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

interface Question {
  id: number;
  sessionId: number;
  title: string;
  description: string;
  score: number;
  testCases: TestCase[];
}

interface Session {
  id: number;
  classroomId: number;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
  totalScore: number;
  questions: Question[];
}

interface TestResult {
  input: string;
  expectedOutput: string;
  actualOutput: string;
  passed: boolean;
  executionTime?: string;
  memory?: string;
  error?: string;
}

interface PistonRuntime {
  language: string;
  version: string;
  aliases: string[];
}

const LANGUAGE_CONFIGS = {
  javascript: { 
    pistonLang: "javascript", 
    version: "18.15.0", 
    defaultCode: "// Write your JavaScript code here\n\nfunction solution() {\n  // Your code here\n}\n\nsolution();" 
  },
  python: { 
    pistonLang: "python", 
    version: "3.10.0", 
    defaultCode: "# Write your Python code here\n\ndef solution():\n    # Your code here\n    pass\n\nsolution()" 
  },
  c: { 
    pistonLang: "c", 
    version: "10.2.0", 
    defaultCode: "// Write your C code here\n#include <stdio.h>\n\nint main() {\n    // Your code here\n    return 0;\n}" 
  },
};

type LanguageKey = keyof typeof LANGUAGE_CONFIGS;

export default function SessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const sessionId = React.use(params).sessionId;
  
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageKey>("javascript");
  const [code, setCode] = useState<Record<number, Record<LanguageKey, string>>>({});
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<string>("");
  const [availableRuntimes, setAvailableRuntimes] = useState<PistonRuntime[]>([]);

  const editorRef = useRef<any>(null);

  // Fetch session data
  const fetchSession = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("access_token");
      if (!token) {
        router.push("/auth/signin");
        return;
      }

      const response = await axios.get(
        `http://localhost:3001/student/session/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      setSession(response.data);
      
      // Initialize code storage for each question
      const initialCode: Record<number, Record<LanguageKey, string>> = {};
      response.data.questions.forEach((q: Question) => {
        initialCode[q.id] = {
          javascript: LANGUAGE_CONFIGS.javascript.defaultCode,
          python: LANGUAGE_CONFIGS.python.defaultCode,
          c: LANGUAGE_CONFIGS.c.defaultCode,
        };
      });
      setCode(initialCode);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching session:", error);
      setLoading(false);
    }
  };

  // Calculate time remaining
  const calculateTimeRemaining = () => {
    if (!session) return;
    
    const now = new Date().getTime();
    const end = new Date(session.endTime).getTime();
    const diff = end - now;
    
    if (diff <= 0) {
      setTimeRemaining("Session Ended");
      return;
    }
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    
    setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
  };

  // Run code against visible test cases using Piston API
  const handleRunCode = async () => {
    if (!session || !session.questions[currentQuestionIndex]) return;
    
    const currentQuestion = session.questions[currentQuestionIndex];
    const currentCode = code[currentQuestion.id]?.[selectedLanguage] || "";
    
    if (!currentCode.trim()) {
      alert("Please write some code before running!");
      return;
    }
    
    setIsRunning(true);
    setTestResults([]);
    
    try {
      const visibleTestCases = currentQuestion.testCases.filter(tc => !tc.isHidden);
      const results: TestResult[] = [];
      
      for (const testCase of visibleTestCases) {
        try {
          const response = await axios.post("https://emkc.org/api/v2/piston/execute", {
            language: LANGUAGE_CONFIGS[selectedLanguage].pistonLang,
            version: LANGUAGE_CONFIGS[selectedLanguage].version,
            files: [{
              content: currentCode
            }],
            stdin: testCase.input
          });
          
          const output = response.data.run.output?.trim() || "";
          const expected = testCase.expectedOutput.trim();
          
          results.push({
            input: testCase.input,
            expectedOutput: expected,
            actualOutput: output,
            passed: output === expected,
            executionTime: response.data.run.code === 0 ? "Success" : "Error",
            error: response.data.run.stderr || undefined
          });
        } catch (error) {
          results.push({
            input: testCase.input,
            expectedOutput: testCase.expectedOutput,
            actualOutput: "",
            passed: false,
            error: "Execution failed"
          });
        }
      }
      
      setTestResults(results);
    } catch (error) {
      console.error("Error running code:", error);
      alert("Failed to run code. Please try again.");
    } finally {
      setIsRunning(false);
    }
  };

  // Submit solution to backend
  const handleSubmit = async () => {
    if (!session || !session.questions[currentQuestionIndex]) return;
    
    const currentQuestion = session.questions[currentQuestionIndex];
    const currentCode = code[currentQuestion.id]?.[selectedLanguage] || "";
    
    if (!currentCode.trim()) {
      alert("Please write some code before submitting!");
      return;
    }
    
    if (!confirm("Are you sure you want to submit this solution?")) {
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      // Run code against ALL test cases (including hidden ones)
      const allTestCases = currentQuestion.testCases;
      let passedTests = 0;
      let output = "";
      let error = "";
      
      for (const testCase of allTestCases) {
        try {
          const response = await axios.post("https://emkc.org/api/v2/piston/execute", {
            language: LANGUAGE_CONFIGS[selectedLanguage].pistonLang,
            version: LANGUAGE_CONFIGS[selectedLanguage].version,
            files: [{
              content: currentCode
            }],
            stdin: testCase.input
          });
          
          const testOutput = response.data.run.output?.trim() || "";
          const expected = testCase.expectedOutput.trim();
          
          if (testOutput === expected) {
            passedTests++;
          }
          
          // Store output and error from the last test case
          output = testOutput;
          if (response.data.run.stderr) {
            error = response.data.run.stderr;
          }
        } catch (execError) {
          error = "Execution failed";
        }
      }
      
      // Calculate score based on passed tests
      const totalTests = allTestCases.length;
      const score = totalTests > 0 ? Math.round((passedTests / totalTests) * currentQuestion.score) : 0;
      const isSuccessful = passedTests === totalTests;
      
      // Submit with calculated score and success status
      const token = localStorage.getItem("access_token");
      await axios.post(
        `http://localhost:3001/student/session/${sessionId}/submit`,
        {
          questionId: currentQuestion.id,
          code: currentCode,
          language: selectedLanguage,
          score: score,
          isSuccessful: isSuccessful,
          output: output || null,
          error: error || null,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      
      alert("Solution submitted successfully!");
      // Navigate back to course page
      router.push(`/student/course/${session.classroomId}`);
    } catch (error) {
      console.error("Error submitting solution:", error);
      alert("Failed to submit solution. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle code change
  const handleCodeChange = (value: string | undefined) => {
    if (!session || !session.questions[currentQuestionIndex] || value === undefined) return;
    
    const currentQuestion = session.questions[currentQuestionIndex];
    setCode(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        [selectedLanguage]: value,
      },
    }));
  };

  // Handle language change
  const handleLanguageChange = (newLanguage: LanguageKey) => {
    setSelectedLanguage(newLanguage);
    setTestResults([]);
  };

  // Effects
  useEffect(() => {
    fetchSession();
  }, [sessionId]);

  useEffect(() => {
    if (session) {
      calculateTimeRemaining();
      const interval = setInterval(calculateTimeRemaining, 1000);
      return () => clearInterval(interval);
    }
  }, [session]);

  useEffect(() => {
    // Reset test results when changing questions
    setTestResults([]);
  }, [currentQuestionIndex]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading session...</p>
        </div>
      </div>
    );
  }

  if (!session || !session.questions || session.questions.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 dark:text-gray-400">Session not found or no questions available</p>
        </div>
      </div>
    );
  }

  const currentQuestion = session.questions[currentQuestionIndex];
  const currentCode = code[currentQuestion.id]?.[selectedLanguage] || LANGUAGE_CONFIGS[selectedLanguage].defaultCode;

  return (
    <div className="h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{session.title}</h1>
          <span className="text-sm text-gray-600 dark:text-gray-400">
            Question {currentQuestionIndex + 1} of {session.questions.length}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="font-medium text-gray-900 dark:text-white">{timeRemaining}</span>
          </div>
        </div>
      </header>

      {/* Main Content - Split Pane */}
      <div className="flex-1 overflow-hidden">
        <Split
          className="flex h-full"
          sizes={[40, 60]}
          minSize={300}
          gutterSize={8}
          snapOffset={30}
          dragInterval={1}
          direction="horizontal"
          cursor="col-resize"
        >
          {/* Left Pane - Question Panel */}
          <div className="flex flex-col h-full bg-white dark:bg-gray-800 overflow-hidden">
            {/* Question Navigation */}
            <div className="border-b border-gray-200 dark:border-gray-700 p-4">
              <div className="flex gap-2 overflow-x-auto">
                {session.questions.map((q, idx) => (
                  <button
                    key={q.id}
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                      idx === currentQuestionIndex
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                    }`}
                  >
                    Q{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Question Details */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  {currentQuestion.title}
                </h2>
                <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                  <span className="flex items-center gap-1">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                    </svg>
                    Score: {currentQuestion.score}
                  </span>
                </div>
              </div>

              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Description</h3>
                <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{currentQuestion.description}</p>
              </div>

              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">Test Cases</h3>
                <div className="space-y-3">
                  {currentQuestion.testCases.filter(tc => !tc.isHidden).map((testCase, idx) => (
                    <div key={testCase.id} className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                      <h4 className="font-medium text-gray-900 dark:text-white mb-2">Test Case {idx + 1}</h4>
                      <div className="space-y-2 text-sm">
                        <div>
                          <span className="font-medium text-gray-700 dark:text-gray-300">Input:</span>
                          <pre className="mt-1 bg-gray-100 dark:bg-gray-800 p-2 rounded text-gray-800 dark:text-gray-200 overflow-x-auto">{testCase.input}</pre>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700 dark:text-gray-300">Expected Output:</span>
                          <pre className="mt-1 bg-gray-100 dark:bg-gray-800 p-2 rounded text-gray-800 dark:text-gray-200 overflow-x-auto">{testCase.expectedOutput}</pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Test Results */}
              {testResults.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">Results</h3>
                  <div className="space-y-3">
                    {testResults.map((result, idx) => (
                      <div key={idx} className={`rounded-lg p-4 ${result.passed ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'}`}>
                        <div className="flex items-center gap-2 mb-2">
                          {result.passed ? (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-green-600 dark:text-green-400" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                            </svg>
                          ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-600 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                            </svg>
                          )}
                          <span className={`font-medium ${result.passed ? 'text-green-900 dark:text-green-100' : 'text-red-900 dark:text-red-100'}`}>
                            Test Case {idx + 1} - {result.passed ? 'Passed' : 'Failed'}
                          </span>
                        </div>
                        <div className="text-sm space-y-1">
                          <div>
                            <span className="font-medium">Input: </span>
                            <span className="text-gray-700 dark:text-gray-300">{result.input}</span>
                          </div>
                          <div>
                            <span className="font-medium">Expected: </span>
                            <span className="text-gray-700 dark:text-gray-300">{result.expectedOutput}</span>
                          </div>
                          <div>
                            <span className="font-medium">Got: </span>
                            <span className="text-gray-700 dark:text-gray-300">{result.actualOutput || 'No output'}</span>
                          </div>
                          {result.error && (
                            <div className="text-red-600 dark:text-red-400">
                              <span className="font-medium">Error: </span>
                              {result.error}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane - Code Editor */}
          <div className="flex flex-col h-full bg-gray-900">
            {/* Editor Toolbar */}
            <div className="bg-gray-800 border-b border-gray-700 p-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-gray-300">Language:</label>
                <select
                  value={selectedLanguage}
                  onChange={(e) => handleLanguageChange(e.target.value as LanguageKey)}
                  className="bg-gray-700 text-gray-200 border border-gray-600 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python</option>
                  <option value="c">C</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRunCode}
                  disabled={isRunning}
                  className="flex items-center gap-2 px-4 py-1.5 text-sm font-medium text-white bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded transition-colors"
                >
                  {isRunning ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></div>
                      Running...
                    </>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                      </svg>
                      Run
                    </>
                  )}
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-4 py-1.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></div>
                      Submitting...
                    </>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                      </svg>
                      Submit
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Monaco Editor */}
            <div className="flex-1 overflow-hidden">
              <Editor
                height="100%"
                language={selectedLanguage === 'c' ? 'c' : selectedLanguage}
                value={currentCode}
                onChange={handleCodeChange}
                theme="vs-dark"
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  wordWrap: 'on',
                }}
                onMount={(editor) => {
                  editorRef.current = editor;
                }}
              />
            </div>
          </div>
        </Split>
      </div>
    </div>
  );
}
