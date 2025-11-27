
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { QuizGenerationParams, Question } from "../types";

// Define the response schema for strict JSON generation
const quizSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      text: {
        type: Type.STRING,
        description: "The question text.",
      },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "An array of 4 possible answers.",
      },
      correctOptionIndex: {
        type: Type.INTEGER,
        description: "The index (0-3) of the correct answer in the options array.",
      },
      explanation: {
        type: Type.STRING,
        description: "A short explanation of why the answer is correct.",
      },
    },
    required: ["text", "options", "correctOptionIndex", "explanation"],
  },
};

const BATCH_SIZE = 10; // Conservative batch size to ensure high quality and prevent JSON truncation
const CONCURRENT_REQUESTS = 3; // Number of parallel requests

async function generateBatch(
  ai: GoogleGenAI,
  params: Omit<QuizGenerationParams, 'onProgress'>, 
  count: number,
  batchIndex: number
): Promise<Question[]> {
  const prompt = `
    Generate a quiz about "${params.topic}".
    Difficulty Level: ${params.difficulty}.
    Number of Questions: ${count}.
    Batch Number: ${batchIndex + 1}.
    
    ${params.context ? `Additional Context/Conditions: ${params.context}` : ''}

    Ensure the questions are distinct, accurate, and directly related to the topic.
    Provide exactly 4 options for each question.
    Ensure the correctOptionIndex is a valid index (0-3).
    Return ONLY the JSON array.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: quizSchema,
      systemInstruction: "You are an expert tutor and quiz master capable of generating high-quality educational content.",
    },
  });

  const rawText = response.text;
  if (!rawText) throw new Error("No response text received from Gemini.");

  try {
    const parsedData = JSON.parse(rawText);
    return parsedData.map((q: any, index: number) => ({
      id: `q-${Date.now()}-${batchIndex}-${index}-${Math.random().toString(36).substr(2, 9)}`,
      text: q.text,
      options: q.options,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation,
    }));
  } catch (e) {
    console.error("Failed to parse batch", e);
    return [];
  }
}

export const generateQuizQuestions = async (params: QuizGenerationParams): Promise<Question[]> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key is missing. Please set the API_KEY environment variable or select a key.");
  }

  // Create client instance fresh for each call to ensure key is up to date
  const ai = new GoogleGenAI({ apiKey });

  const totalQuestions = params.questionCount;
  const allQuestions: Question[] = [];
  
  // Calculate batches
  const numBatches = Math.ceil(totalQuestions / BATCH_SIZE);
  const batchesToProcess = Array.from({ length: numBatches }, (_, i) => i);
  
  // Process in chunks of concurrent requests
  for (let i = 0; i < batchesToProcess.length; i += CONCURRENT_REQUESTS) {
    const currentBatchIndices = batchesToProcess.slice(i, i + CONCURRENT_REQUESTS);
    
    const batchPromises = currentBatchIndices.map(batchIndex => {
      // Calculate how many questions for this specific batch
      // Most batches are BATCH_SIZE, last one might be smaller
      const questionsRemaining = totalQuestions - (batchIndex * BATCH_SIZE);
      const count = Math.min(BATCH_SIZE, questionsRemaining);
      
      return generateBatch(ai, params, count, batchIndex)
        .then(questions => {
          if (params.onProgress) {
            params.onProgress(allQuestions.length + questions.length, totalQuestions);
          }
          return questions;
        });
    });

    const results = await Promise.all(batchPromises);
    results.forEach(batchQuestions => {
      allQuestions.push(...batchQuestions);
    });
    
    // Notify progress after chunk completion
    if (params.onProgress) {
      params.onProgress(allQuestions.length, totalQuestions);
    }
  }

  if (allQuestions.length === 0) {
     throw new Error("Failed to generate any questions. Please try again.");
  }

  return allQuestions;
};
