
import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Brain, 
  Play, 
  History, 
  Trophy, 
  ChevronRight, 
  AlertCircle, 
  Trash2, 
  RefreshCw,
  Target,
  ArrowLeft,
  CheckCircle,
  XCircle,
  BarChart3,
  Key
} from 'lucide-react';
import { generateQuizQuestions } from './services/geminiService';
import { Quiz, QuizAttempt, Difficulty, Question, AppView } from './types';
import { Button } from './components/Button';

// --- Helper Functions for Storage ---
const loadQuizzes = (): Quiz[] => {
  const stored = localStorage.getItem('mindforge_quizzes');
  return stored ? JSON.parse(stored) : [];
};

const saveQuizzes = (quizzes: Quiz[]) => {
  localStorage.setItem('mindforge_quizzes', JSON.stringify(quizzes));
};

const loadAttempts = (): QuizAttempt[] => {
  const stored = localStorage.getItem('mindforge_attempts');
  return stored ? JSON.parse(stored) : [];
};

const saveAttempts = (attempts: QuizAttempt[]) => {
  localStorage.setItem('mindforge_attempts', JSON.stringify(attempts));
};

export default function App() {
  // --- State ---
  const [view, setView] = useState<AppView>('dashboard');
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  
  // Creation State
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState({ current: 0, total: 0 });
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>(Difficulty.Medium);
  const [questionCount, setQuestionCount] = useState(10);
  const [context, setContext] = useState('');
  const [creationError, setCreationError] = useState<string | null>(null);

  // Play State
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswerRevealed, setIsAnswerRevealed] = useState(false);
  const [currentWrongIds, setCurrentWrongIds] = useState<string[]>([]);
  const [currentScore, setCurrentScore] = useState(0);
  const [startTime, setStartTime] = useState(0);
  
  // Weakness Practice Mode State
  const [isWeaknessMode, setIsWeaknessMode] = useState(false);

  // --- Effects ---
  useEffect(() => {
    setQuizzes(loadQuizzes());
    setAttempts(loadAttempts());
    
    // Check for API Key on mount
    checkApiKey();
  }, []);

  const checkApiKey = async () => {
    const aiStudio = (window as any).aistudio;
    if (aiStudio?.hasSelectedApiKey) {
      await aiStudio.hasSelectedApiKey();
      // We don't necessarily need to store the result, 
      // just ensuring the check runs might help some internal states or we can use it to show a setup UI.
    }
  };

  const requestApiKey = async () => {
    const aiStudio = (window as any).aistudio;
    if (aiStudio?.openSelectKey) {
      await aiStudio.openSelectKey();
    } else {
      alert("API Key selection is not available in this environment.");
    }
  };

  // --- Actions ---

  const handleGenerateQuiz = async () => {
    if (!topic.trim()) {
      setCreationError("Please enter a topic.");
      return;
    }
    
    setIsGenerating(true);
    setCreationError(null);
    setGenerationProgress({ current: 0, total: questionCount });

    try {
      const questions = await generateQuizQuestions({
        topic,
        questionCount,
        difficulty,
        context,
        onProgress: (current, total) => {
          setGenerationProgress({ current, total });
        }
      });

      const newQuiz: Quiz = {
        id: `quiz-${Date.now()}`,
        title: `${topic} Quiz`,
        topic,
        difficulty,
        createdAt: Date.now(),
        questions,
        description: context || `A ${difficulty.toLowerCase()} difficulty quiz about ${topic}.`
      };

      const updatedQuizzes = [newQuiz, ...quizzes];
      setQuizzes(updatedQuizzes);
      saveQuizzes(updatedQuizzes);
      
      // Reset and go to dashboard
      setTopic('');
      setContext('');
      setQuestionCount(10);
      setView('dashboard');
    } catch (err: any) {
      console.error(err);
      if (err.message && (
        err.message.includes('403') || 
        err.message.includes('permission') || 
        err.message.includes('PERMISSION_DENIED') ||
        err.message.includes('Requested entity was not found')
      )) {
        setCreationError("Permission denied or API Key not found. Please select a valid API Key.");
        // Attempt to open the dialog automatically for convenience
        requestApiKey();
      } else {
        setCreationError(err.message || "Failed to generate quiz");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteQuiz = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this quiz and its history?")) {
      const updatedQuizzes = quizzes.filter(q => q.id !== id);
      setQuizzes(updatedQuizzes);
      saveQuizzes(updatedQuizzes);
      
      // Cleanup history
      const updatedAttempts = attempts.filter(a => a.quizId !== id);
      setAttempts(updatedAttempts);
      saveAttempts(updatedAttempts);
    }
  };

  const startQuiz = (quiz: Quiz, weakMode: boolean = false) => {
    let questionsToPlay = quiz.questions;

    if (weakMode) {
      // Find weak questions for this quiz
      const quizAttempts = attempts.filter(a => a.quizId === quiz.id);
      const allWrongIds = new Set<string>();
      quizAttempts.forEach(a => a.wrongQuestionIds.forEach(id => allWrongIds.add(id)));
      
      questionsToPlay = quiz.questions.filter(q => allWrongIds.has(q.id));
      
      if (questionsToPlay.length === 0) {
        alert("You have no weak areas recorded for this quiz yet! Great job!");
        return;
      }
    }

    setActiveQuiz({ ...quiz, questions: questionsToPlay });
    setIsWeaknessMode(weakMode);
    setCurrentQuestionIndex(0);
    setSelectedOption(null);
    setIsAnswerRevealed(false);
    setCurrentScore(0);
    setCurrentWrongIds([]);
    setStartTime(Date.now());
    setView('play');
  };

  const handleAnswerSubmit = () => {
    if (!activeQuiz || selectedOption === null) return;
    
    setIsAnswerRevealed(true);
    const currentQuestion = activeQuiz.questions[currentQuestionIndex];
    const isCorrect = selectedOption === currentQuestion.correctOptionIndex;

    if (isCorrect) {
      setCurrentScore(prev => prev + 1);
    } else {
      setCurrentWrongIds(prev => [...prev, currentQuestion.id]);
    }
  };

  const handleNextQuestion = () => {
    if (!activeQuiz) return;

    if (currentQuestionIndex < activeQuiz.questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
      setSelectedOption(null);
      setIsAnswerRevealed(false);
    } else {
      finishQuiz();
    }
  };

  const finishQuiz = () => {
    if (!activeQuiz) return;
    
    const timeTaken = (Date.now() - startTime) / 1000;
    
    // In weak mode, we are practicing specific questions.
    // If we get them right this time, do we remove them from the "weak" list?
    // The current logic simply records a new attempt. 
    // The "weak" logic in startQuiz aggregates ALL attempts. 
    // To truly "clear" a weakness, we might need more complex logic, 
    // but for this app, simply recording the new attempt is sufficient.
    
    const newAttempt: QuizAttempt = {
      id: `attempt-${Date.now()}`,
      quizId: activeQuiz.id,
      timestamp: Date.now(),
      score: currentScore,
      totalQuestions: activeQuiz.questions.length,
      wrongQuestionIds: currentWrongIds,
      timeTakenSeconds: timeTaken
    };

    const updatedAttempts = [...attempts, newAttempt];
    setAttempts(updatedAttempts);
    saveAttempts(updatedAttempts);
    setView('results');
  };

  // --- Sub-Components (Render Helpers) ---

  const renderDashboard = () => (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">My Library</h1>
          <p className="text-slate-500 mt-1">Manage and play your AI-generated quizzes</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={requestApiKey} className="hidden md:flex">
             <Key className="w-4 h-4 mr-2" /> API Key
          </Button>
          <Button onClick={() => setView('create')} className="shadow-lg shadow-indigo-200">
            <Plus className="w-5 h-5 mr-2" />
            Create New Quiz
          </Button>
        </div>
      </div>

      {quizzes.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-300">
          <Brain className="w-16 h-16 text-indigo-200 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-slate-700">No quizzes yet</h3>
          <p className="text-slate-500 max-w-md mx-auto mt-2 mb-6">
            Generate your first AI-powered quiz on any topic you can imagine.
          </p>
          <div className="flex gap-4 justify-center">
             <Button variant="secondary" onClick={requestApiKey}>
               Set API Key
            </Button>
            <Button variant="primary" onClick={() => setView('create')}>
              Start Generating
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {quizzes.map(quiz => {
            // Calculate stats
            const quizAttempts = attempts.filter(a => a.quizId === quiz.id);
            const latestScore = quizAttempts.length > 0 ? quizAttempts[quizAttempts.length - 1].score : null;
            const totalQ = quiz.questions.length;
            
            // Check for weaknesses
            const allWrongIds = new Set<string>();
            quizAttempts.forEach(a => a.wrongQuestionIds.forEach(id => allWrongIds.add(id)));
            const hasWeaknesses = allWrongIds.size > 0;

            return (
              <div key={quiz.id} className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col h-full">
                <div className="p-5 flex-1">
                  <div className="flex justify-between items-start mb-3">
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full 
                      ${quiz.difficulty === 'Easy' ? 'bg-green-100 text-green-700' : 
                        quiz.difficulty === 'Medium' ? 'bg-yellow-100 text-yellow-700' : 
                        'bg-red-100 text-red-700'}`}>
                      {quiz.difficulty}
                    </span>
                    <button 
                      onClick={(e) => handleDeleteQuiz(quiz.id, e)}
                      className="text-slate-400 hover:text-red-500 transition-colors p-1"
                      title="Delete Quiz"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-1 line-clamp-1" title={quiz.title}>{quiz.title}</h3>
                  <div className="text-xs text-slate-400 mb-3">{new Date(quiz.createdAt).toLocaleDateString()} • {quiz.questions.length} Questions</div>
                  <p className="text-sm text-slate-500 mb-4 line-clamp-2 min-h-[2.5em]">{quiz.description}</p>
                  
                  <div className="flex items-center text-sm text-slate-600 space-x-4">
                    <span className="flex items-center" title="Times Played">
                      <History size={14} className="mr-1" />
                      {quizAttempts.length}
                    </span>
                    <span className="flex items-center" title="Last Score">
                      <BarChart3 size={14} className="mr-1" />
                      {latestScore !== null ? `${Math.round((latestScore / totalQ) * 100)}%` : '-'}
                    </span>
                  </div>
                </div>
                
                <div className="bg-slate-50 p-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                  <Button 
                    variant="primary" 
                    size="sm" 
                    className={hasWeaknesses ? "" : "col-span-2"}
                    onClick={() => startQuiz(quiz)}
                  >
                    <Play size={16} className="mr-2" /> Play
                  </Button>
                  {hasWeaknesses && (
                    <Button 
                      variant="secondary" 
                      size="sm"
                      title="Practice questions you missed previously"
                      onClick={() => startQuiz(quiz, true)}
                    >
                      <Target size={16} className="mr-1" /> Weak Areas
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderCreator = () => (
    <div className="max-w-2xl mx-auto p-6">
      <Button variant="ghost" className="mb-6 pl-0 hover:bg-transparent hover:text-indigo-600" onClick={() => !isGenerating && setView('dashboard')}>
        <ArrowLeft size={20} className="mr-2" /> Back to Dashboard
      </Button>
      
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <Brain className="text-indigo-600" />
            Generate New Quiz
          </h2>
          <p className="text-slate-500 mt-2">
            Describe what you want to learn, and our AI will create a custom quiz for you.
          </p>
        </div>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Topic or Subject
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Quantum Physics, 19th Century Art, JavaScript Promises"
              disabled={isGenerating}
              className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                disabled={isGenerating}
                className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white disabled:bg-slate-50"
              >
                {Object.values(Difficulty).map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Question Count: {questionCount}
              </label>
              <input
                type="range"
                min="5"
                max="1000" 
                step="5"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                disabled={isGenerating}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 disabled:opacity-50"
              />
              <div className="flex justify-between text-xs text-slate-400 mt-1">
                <span>5</span>
                <span>1000</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Specific Instructions (Optional)
            </label>
            <textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g., Focus on dates, include a mix of conceptual and practical questions..."
              rows={3}
              disabled={isGenerating}
              className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
            />
          </div>

          {creationError && (
            <div className="p-4 bg-red-50 text-red-700 rounded-lg flex items-center gap-2 text-sm">
              <AlertCircle size={16} />
              <span>{creationError}</span>
              {(creationError.includes('Key') || creationError.includes('Permission')) && (
                <Button size="sm" variant="secondary" onClick={requestApiKey} className="ml-auto">
                  Select Key
                </Button>
              )}
            </div>
          )}

          {isGenerating && (
             <div className="bg-indigo-50 rounded-lg p-4">
                <div className="flex justify-between text-sm font-medium text-indigo-900 mb-2">
                   <span>Generating questions...</span>
                   <span>{Math.round((generationProgress.current / generationProgress.total) * 100) || 0}%</span>
                </div>
                <div className="w-full bg-indigo-200 rounded-full h-2.5">
                  <div 
                    className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300" 
                    style={{ width: `${(generationProgress.current / generationProgress.total) * 100}%` }}
                  ></div>
                </div>
                <p className="text-xs text-indigo-600 mt-2 text-center">
                   Created {generationProgress.current} of {generationProgress.total} questions
                </p>
             </div>
          )}

          <div className="pt-4">
            <Button 
              onClick={handleGenerateQuiz} 
              isLoading={isGenerating} 
              className="w-full"
              size="lg"
              disabled={isGenerating}
            >
              {isGenerating ? 'AI is Working...' : 'Generate Quiz'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderPlay = () => {
    if (!activeQuiz) return null;
    const currentQuestion = activeQuiz.questions[currentQuestionIndex];
    const progress = ((currentQuestionIndex) / activeQuiz.questions.length) * 100;

    return (
      <div className="max-w-3xl mx-auto p-4 md:p-6 min-h-screen flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <Button variant="ghost" size="sm" onClick={() => setView('dashboard')}>
            <XCircle size={20} className="mr-2" /> Quit
          </Button>
          <div className="flex flex-col items-center">
            <div className="text-sm font-medium text-slate-500">
              {isWeaknessMode ? 'Weakness Practice' : activeQuiz.topic}
            </div>
          </div>
          <div className="text-sm font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full whitespace-nowrap">
            {currentQuestionIndex + 1} / {activeQuiz.questions.length}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-200 h-2 rounded-full mb-8">
          <div 
            className="bg-indigo-600 h-2 rounded-full transition-all duration-500 ease-out" 
            style={{ width: `${progress}%` }}
          ></div>
        </div>

        {/* Question Card */}
        <div className="flex-1">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-10 mb-6">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 leading-relaxed mb-8">
              {currentQuestion.text}
            </h2>

            <div className="space-y-4">
              {currentQuestion.options.map((option, idx) => {
                let cardStyle = "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50";
                
                if (isAnswerRevealed) {
                  if (idx === currentQuestion.correctOptionIndex) {
                    cardStyle = "border-green-500 bg-green-50 text-green-800 ring-1 ring-green-500";
                  } else if (idx === selectedOption) {
                    cardStyle = "border-red-500 bg-red-50 text-red-800 ring-1 ring-red-500";
                  } else {
                    cardStyle = "border-slate-100 opacity-50";
                  }
                } else if (selectedOption === idx) {
                  cardStyle = "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600";
                }

                return (
                  <button
                    key={idx}
                    onClick={() => !isAnswerRevealed && setSelectedOption(idx)}
                    disabled={isAnswerRevealed}
                    className={`w-full text-left p-4 rounded-xl border-2 transition-all duration-200 font-medium ${cardStyle}`}
                  >
                    <div className="flex items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold mr-4 border flex-shrink-0
                        ${isAnswerRevealed && idx === currentQuestion.correctOptionIndex ? 'bg-green-500 border-green-500 text-white' : 
                          isAnswerRevealed && idx === selectedOption ? 'bg-red-500 border-red-500 text-white' :
                          selectedOption === idx ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-slate-500'}
                      `}>
                        {String.fromCharCode(65 + idx)}
                      </div>
                      <span>{option}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feedback Section */}
          {isAnswerRevealed && (
            <div className={`p-6 rounded-xl mb-6 animate-in fade-in slide-in-from-bottom-4 duration-300
              ${selectedOption === currentQuestion.correctOptionIndex ? 'bg-green-50 border border-green-200' : 'bg-amber-50 border border-amber-200'}`}>
              <div className="flex items-start gap-3">
                {selectedOption === currentQuestion.correctOptionIndex ? (
                  <CheckCircle className="text-green-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="text-amber-600 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className={`font-bold mb-1 ${selectedOption === currentQuestion.correctOptionIndex ? 'text-green-800' : 'text-amber-800'}`}>
                    {selectedOption === currentQuestion.correctOptionIndex ? 'Correct!' : 'Not quite right'}
                  </h4>
                  <p className="text-slate-700 leading-relaxed text-sm">
                    {currentQuestion.explanation}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Bar */}
        <div className="sticky bottom-0 bg-slate-50 pt-4 pb-6 border-t border-slate-200 mt-auto z-10">
          {!isAnswerRevealed ? (
            <Button 
              className="w-full" 
              size="lg" 
              onClick={handleAnswerSubmit}
              disabled={selectedOption === null}
            >
              Check Answer
            </Button>
          ) : (
            <Button 
              className="w-full" 
              size="lg" 
              onClick={handleNextQuestion}
            >
              {currentQuestionIndex < activeQuiz.questions.length - 1 ? (
                <>Next Question <ChevronRight className="ml-2 w-5 h-5" /></>
              ) : (
                <>Finish Quiz <Trophy className="ml-2 w-5 h-5" /></>
              )}
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderResults = () => {
    if (!activeQuiz) return null;
    const percentage = Math.round((currentScore / activeQuiz.questions.length) * 100);
    const hasWeaknesses = currentWrongIds.length > 0;

    return (
      <div className="max-w-2xl mx-auto p-6 text-center">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-8 md:p-12 overflow-hidden relative">
          {/* Confetti effect could go here */}
          
          <div className="inline-flex items-center justify-center p-4 bg-indigo-50 rounded-full mb-6">
            <Trophy className={`w-12 h-12 ${percentage >= 80 ? 'text-yellow-500' : 'text-indigo-600'}`} />
          </div>

          <h1 className="text-3xl font-bold text-slate-900 mb-2">Quiz Complete!</h1>
          <p className="text-slate-500 mb-8">You just finished {activeQuiz.title}</p>

          <div className="flex justify-center items-end gap-2 mb-8">
            <span className="text-6xl font-bold text-indigo-600">{percentage}%</span>
            <span className="text-slate-400 font-medium mb-2">Score</span>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-8 text-left">
            <div className="bg-green-50 p-4 rounded-xl border border-green-100">
              <div className="text-green-600 font-bold text-xl">{currentScore}</div>
              <div className="text-green-800 text-sm">Correct Answers</div>
            </div>
            <div className="bg-red-50 p-4 rounded-xl border border-red-100">
              <div className="text-red-600 font-bold text-xl">{activeQuiz.questions.length - currentScore}</div>
              <div className="text-red-800 text-sm">Incorrect Answers</div>
            </div>
          </div>

          <div className="space-y-3">
            <Button className="w-full" onClick={() => setView('dashboard')}>
              Back to Dashboard
            </Button>
            
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => startQuiz(activeQuiz)}>
                <RefreshCw className="w-4 h-4 mr-2" /> Play Again
              </Button>
              <Button 
                variant="secondary" 
                onClick={() => startQuiz(activeQuiz, true)}
                disabled={!hasWeaknesses}
                title={!hasWeaknesses ? "You got everything right!" : "Practice missed questions"}
              >
                <Target className="w-4 h-4 mr-2" /> Practice Weaknesses
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      {view === 'dashboard' && renderDashboard()}
      {view === 'create' && renderCreator()}
      {view === 'play' && renderPlay()}
      {view === 'results' && renderResults()}
    </div>
  );
}
