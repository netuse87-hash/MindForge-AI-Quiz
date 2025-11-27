
export enum Difficulty {
  Easy = 'Easy',
  Medium = 'Medium',
  Hard = 'Hard',
  Expert = 'Expert'
}

export interface Question {
  id: string;
  text: string;
  options: string[];
  correctOptionIndex: number; // 0-3
  explanation: string;
}

export interface Quiz {
  id: string;
  title: string;
  topic: string;
  difficulty: Difficulty;
  createdAt: number;
  questions: Question[];
  description: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  timestamp: number;
  score: number;
  totalQuestions: number;
  wrongQuestionIds: string[]; // IDs of questions answered incorrectly
  timeTakenSeconds: number;
}

export interface QuizGenerationParams {
  topic: string;
  questionCount: number;
  difficulty: Difficulty;
  context?: string; // Optional extra instructions
  onProgress?: (progress: number, total: number) => void;
}

export type AppView = 'dashboard' | 'create' | 'play' | 'results' | 'history';
