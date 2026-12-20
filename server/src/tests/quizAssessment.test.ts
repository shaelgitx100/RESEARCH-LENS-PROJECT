import { describe, expect, it } from 'vitest';
import {
  computeDifficultyDistribution,
  evaluateAttemptAnswers,
  questionSimilarity,
  sanitizeAttemptForClient,
  sanitizeQuizForClient,
  validateAndNormalizeQuestions,
} from '../Services/quizService.js';
import { Quiz, QuizAttempt } from '../Models/Quiz.js';

function makeValidRawQuestions() {
  return [
    {
      type: 'single' as const,
      statement: 'What is the primary objective of the proposed transformer architecture in this study?',
      options: ['Reduce memory usage', 'Improve sequence modeling accuracy', 'Replace all CNN layers', 'Eliminate training data'],
      correctIndices: [1],
      explanation: 'The paper explicitly states its goal is improving sequence modeling accuracy.',
      difficulty: 'Easy' as const,
      topic: 'Objectives',
      sectionRef: 'Abstract',
    },
    {
      type: 'single' as const,
      statement: 'Which benchmark dataset was used to evaluate generalization across domains?',
      options: ['MNIST', 'ImageNet-1K', 'GLUE-X', 'CIFAR-10'],
      correctIndices: [2],
      explanation: 'Section 4 describes evaluating cross-domain generalization on GLUE-X.',
      difficulty: 'Easy' as const,
      topic: 'Datasets',
      sectionRef: 'Section 4',
    },
    {
      type: 'single' as const,
      statement: 'Which regularization method prevented overfitting during fine-tuning?',
      options: ['Dropout scheduling', 'Random cropping', 'Batch shuffling', 'Label smoothing removal'],
      correctIndices: [0],
      explanation: 'Dropout scheduling is credited in the ablation study.',
      difficulty: 'Intermediate' as const,
      topic: 'Methodology',
      sectionRef: 'Section 3.2',
    },
    {
      type: 'single' as const,
      statement: 'How did inference latency change after applying structured pruning?',
      options: ['Increased by 40%', 'Stayed identical', 'Decreased by 35%', 'Doubled'],
      correctIndices: [2],
      explanation: 'Table 2 reports a 35% reduction in inference latency.',
      difficulty: 'Intermediate' as const,
      topic: 'Results',
      sectionRef: 'Table 2',
    },
    {
      type: 'multiple' as const,
      statement: 'Which two limitations do the authors acknowledge regarding their experimental setup?',
      options: ['Small non-English sample', 'High GPU cost for pretraining', 'No baseline comparisons', 'Unlabeled test split'],
      correctIndices: [0, 1],
      explanation: 'The limitations section highlights small non-English samples and high compute cost.',
      difficulty: 'Advanced' as const,
      topic: 'Limitations',
      sectionRef: 'Section 6',
    },
    {
      type: 'multiple' as const,
      statement: 'Which evaluation metrics were tracked in the ablation experiments?',
      options: ['Macro F1', 'Exact Match', 'BLEU-1 only', 'Perplexity'],
      correctIndices: [0, 1, 3],
      explanation: 'Section 4.1 lists Macro F1, Exact Match, and Perplexity.',
      difficulty: 'Intermediate' as const,
      topic: 'Evaluation',
      sectionRef: 'Section 4.1',
    },
    {
      type: 'true_false' as const,
      statement: 'The authors conclude that removing positional encoding improves long-context retrieval.',
      options: ['True', 'False'],
      correctIndices: [1],
      explanation: 'Removing positional encoding degraded long-context retrieval significantly.',
      difficulty: 'Easy' as const,
      topic: 'Findings',
      sectionRef: 'Section 5',
    },
    {
      type: 'true_false' as const,
      statement: 'Mixed-precision training achieved comparable accuracy while lowering peak VRAM usage.',
      options: ['True', 'False'],
      correctIndices: [0],
      explanation: 'Peak VRAM dropped without degrading final accuracy.',
      difficulty: 'Intermediate' as const,
      topic: 'Optimization',
      sectionRef: 'Section 3.4',
    },
    {
      type: 'reasoning' as const,
      statement: 'If a practitioner deploys this model on edge devices with 4 GB RAM, which finding is most relevant?',
      options: ['Increasing layer depth', 'Structured pruning + INT8 quantization', 'Using larger batch sizes', 'Disabling attention masks'],
      correctIndices: [1],
      explanation: 'Structured pruning and INT8 quantization cut memory footprint for constrained devices.',
      difficulty: 'Advanced' as const,
      topic: 'Application',
      sectionRef: 'Discussion',
    },
    {
      type: 'reasoning' as const,
      statement: 'Which future research direction directly addresses the paper’s cross-lingual generalization gap?',
      options: ['Training only on English news', 'Multilingual continual pretraining', 'Removing validation splits', 'Increasing learning rate permanently'],
      correctIndices: [1],
      explanation: 'The authors recommend multilingual continual pretraining for non-English performance.',
      difficulty: 'Advanced' as const,
      topic: 'Future Work',
      sectionRef: 'Section 7',
    },
  ];
}

describe('Quiz generation validation', () => {
  it('validates 10 balanced questions and computes difficulty distribution', () => {
    const questions = validateAndNormalizeQuestions(makeValidRawQuestions());
    expect(questions).toHaveLength(10);
    expect(computeDifficultyDistribution(questions)).toEqual({
      Easy: 3,
      Intermediate: 4,
      Advanced: 3,
    });
  });

  it('rejects duplicate options, invalid multiple-select counts, and near-duplicate questions', () => {
    const dupOpts = makeValidRawQuestions();
    dupOpts[0].options = ['Same', 'Same', 'Different A', 'Different B'];
    expect(() => validateAndNormalizeQuestions(dupOpts)).toThrow(/duplicate/i);

    const badMulti = makeValidRawQuestions();
    badMulti[4].correctIndices = [0];
    expect(() => validateAndNormalizeQuestions(badMulti)).toThrow(/2 or 3/i);

    const dupQ = makeValidRawQuestions();
    dupQ[1].statement = dupQ[0].statement;
    expect(() => validateAndNormalizeQuestions(dupQ)).toThrow(/duplicate/i);

    expect(questionSimilarity('primary objective of transformer model', 'primary objective of transformer model')).toBe(1);
  });

  it('rejects exact repeats from previous quizzes on the same paper', () => {
    const raw = makeValidRawQuestions();
    expect(() => validateAndNormalizeQuestions(raw, [raw[0].statement])).toThrow(/previous quiz/i);
  });
});

describe('Answer-key security and backend grading', () => {
  it('strips correctIndices and explanations from client quiz and in-progress attempt payloads', () => {
    const questions = validateAndNormalizeQuestions(makeValidRawQuestions());
    const quiz = sanitizeQuizForClient({
      quizId: 'quiz-1',
      paperId: '507f1f77bcf86cd799439011',
      title: 'Quiz 1',
      questions,
    });
    for (const q of quiz.questions) {
      expect('correctIndices' in q).toBe(false);
      expect('explanation' in q).toBe(false);
    }

    const inProgress = sanitizeAttemptForClient({
      attemptId: 'att-1',
      quizId: 'quiz-1',
      paperId: '507f1f77bcf86cd799439011',
      status: 'in_progress',
      questionSnapshots: questions,
      selectedAnswers: {},
    });
    for (const q of inProgress.questions) {
      expect('correctIndices' in q).toBe(false);
      expect('explanation' in q).toBe(false);
    }

    const completed = sanitizeAttemptForClient({
      attemptId: 'att-1',
      quizId: 'quiz-1',
      paperId: '507f1f77bcf86cd799439011',
      status: 'completed',
      questionSnapshots: questions,
      selectedAnswers: {},
    });
    expect(completed.questions[0].correctIndices).toEqual([1]);
    expect(completed.questions[0].explanation).toBeTruthy();
  });

  it('grades strictly with exact multi-select matching, pass mark, and breakdowns', () => {
    const questions = validateAndNormalizeQuestions(makeValidRawQuestions());
    const answers: Record<string, number[]> = {
      [questions[0].id]: [1], // correct
      [questions[1].id]: [2], // correct
      [questions[2].id]: [0], // correct
      [questions[3].id]: [2], // correct
      [questions[4].id]: [0], // partial multi-select -> incorrect (no partial credit)
      [questions[5].id]: [0, 1, 3], // exact match -> correct
      [questions[6].id]: [1], // correct
      [questions[7].id]: [0], // correct
      // q8 unanswered
      [questions[9].id]: [1], // correct
    };
    const result = evaluateAttemptAnswers(questions, answers, 80);
    expect(result.correctCount).toBe(8);
    expect(result.incorrectCount).toBe(1);
    expect(result.unansweredCount).toBe(1);
    expect(result.score).toBe(80);
    expect(result.passed).toBe(true);
    expect(evaluateAttemptAnswers(questions, { ...answers, [questions[9].id]: [0] }, 80).passed).toBe(false);
    expect(result.difficultyBreakdown.Easy.percentage).toBe(100);
    expect(result.difficultyBreakdown.Advanced.total).toBe(3);
  });

  it('registers Quiz and QuizAttempt Mongoose schemas cleanly', () => {
    expect(Quiz.schema.paths.quizId).toBeDefined();
    expect(Quiz.schema.paths.paperId).toBeDefined();
    expect(QuizAttempt.schema.paths.attemptId).toBeDefined();
    expect(QuizAttempt.schema.paths.questionSnapshots).toBeDefined();
  });
});
