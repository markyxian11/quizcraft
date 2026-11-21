import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { SUBJECT_LIST } from '../lib/assets.ts';
import type { QuizSubject } from '../types.ts';

interface EditableQuestion {
  id?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
  explanation: string;
}

interface QuizBuilderProps {
  editQuizId?: string | null;
  onCancel: () => void;
  onSaved: () => void;
}

function createEmptyQuestion(): EditableQuestion {
  return {
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    points: 20,
    explanation: '',
  };
}

export function QuizBuilder({ editQuizId, onCancel, onSaved }: QuizBuilderProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState<QuizSubject>('Information Technology');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(10);
  const [published, setPublished] = useState(true);
  const [questions, setQuestions] = useState<EditableQuestion[]>([
    createEmptyQuestion(),
  ]);
  const [loading, setLoading] = useState(Boolean(editQuizId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [requestedCount, setRequestedCount] = useState<string>('auto');
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!editQuizId) return;
    let active = true;
    setLoading(true);
    api
      .getQuiz(editQuizId, 'edit')
      .then((quiz) => {
        if (!active) return;
        setTitle(quiz.title);
        setDescription(quiz.description);
        setSubject(quiz.subject);
        setTimeLimitMinutes(quiz.timeLimitMinutes);
        setPublished(quiz.published);
        setQuestions(
          quiz.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: [...q.options],
            correctIndex: q.correctIndex ?? 0,
            points: q.points,
            explanation: q.explanation || '',
          }))
        );
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load quiz.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [editQuizId]);

  function updateQuestion(index: number, patch: Partial<EditableQuestion>) {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    );
  }

  function updateOption(qIndex: number, optIndex: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOptions = q.options.map((opt, oIdx) =>
          oIdx === optIndex ? value : opt
        );
        return { ...q, options: nextOptions };
      })
    );
  }

  function addOption(qIndex: number) {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex || q.options.length >= 6) return q;
        return { ...q, options: [...q.options, ''] };
      })
    );
  }

  function removeOption(qIndex: number, optIndex: number) {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex || q.options.length <= 2) return q;
        const nextOptions = q.options.filter((_, oIdx) => oIdx !== optIndex);
        let nextCorrect = q.correctIndex;
        if (q.correctIndex === optIndex) {
          nextCorrect = 0;
        } else if (q.correctIndex > optIndex) {
          nextCorrect = q.correctIndex - 1;
        }
        return { ...q, options: nextOptions, correctIndex: nextCorrect };
      })
    );
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function removeQuestion(index: number) {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        subject,
        timeLimitMinutes,
        published,
        questions: questions.map((q) => ({
          ...(q.id ? { id: q.id } : {}),
          prompt: q.prompt.trim(),
          options: q.options.map((o) => o.trim()),
          correctIndex: q.correctIndex,
          points: q.points,
          explanation: q.explanation.trim(),
        })),
      };

      if (editQuizId) {
        await api.updateQuiz(editQuizId, payload);
      } else {
        await api.createQuiz(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save quiz.');
    } finally {
      setSaving(false);
    }
  }

  function handleFilePicked(file: File | null) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Uploaded file exceeds the 10 MB limit.');
      return;
    }
    setError(null);
    setScanSuccess(null);
    setSelectedFile(file);
  }

  function readFileAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleScanDocument() {
    if (!selectedFile) return;
    setError(null);
    setScanSuccess(null);
    setScanning(true);
    try {
      const base64Data = await readFileAsBase64(selectedFile);
      const draft = await api.generateQuizFromFile({
        fileName: selectedFile.name,
        mimeType: selectedFile.type,
        base64Data,
        requestedCount:
          requestedCount === 'auto' ? null : Number(requestedCount),
        preferredSubject: subject,
      });

      if (!title.trim()) setTitle(draft.title);
      if (!description.trim()) setDescription(draft.description);
      setSubject(draft.subject);
      setQuestions(
        draft.questions.map((q) => ({
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          points: q.points,
          explanation: q.explanation,
        }))
      );

      const sourceLabel =
        draft.detectedSourceType === 'existing_quiz'
          ? 'extracted from your quiz document'
          : draft.detectedSourceType === 'mixed_document'
            ? 'extracted and generated from your document'
            : 'generated from your study module';

      setScanSuccess(
        `${draft.questions.length} multiple-choice questions ${sourceLabel} ("${selectedFile.name}"). Review and edit below before publishing.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to scan the uploaded document.'
      );
    } finally {
      setScanning(false);
    }
  }

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Loading quiz editor...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Quizzes</span>
          </button>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            {editQuizId ? 'Edit Quiz' : 'Create Interactive Quiz'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>
              {saving
                ? 'Saving...'
                : editQuizId
                  ? 'Save Changes'
                  : published
                    ? 'Publish Quiz'
                    : 'Save Draft'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Main editor column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Document / Study Module Scanner */}
          {!editQuizId && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Import from Study Module or Quiz File
                  </h2>
                  <p className="text-xs text-slate-600">
                    Upload a PDF, Word (.docx), text/markdown notes, or worksheet image to
                    scan and automatically populate multiple-choice questions.
                  </p>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  handleFilePicked(dropped);
                }}
                className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-6 text-center transition-colors ${
                  dragOver
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="flex flex-col items-center gap-2">
                    <FileText className="h-7 w-7 text-blue-600" aria-hidden="true" />
                    <div className="text-sm font-semibold text-slate-900">
                      {selectedFile.name}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {(selectedFile.size / 1024).toFixed(1)} KB · Ready to scan
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Choose a different file
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="h-7 w-7 text-slate-400" aria-hidden="true" />
                    <div className="text-sm font-medium text-slate-700">
                      Drop a module or quiz document here, or{' '}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="font-semibold text-blue-600 hover:text-blue-700 underline underline-offset-2"
                      >
                        browse files
                      </button>
                    </div>
                    <div className="text-xs text-slate-500">
                      Supports PDF, Word (.docx), TXT, Markdown, CSV, and PNG/JPG up to 10 MB
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="scan-question-count"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Question Count
                  </label>
                  <select
                    id="scan-question-count"
                    value={requestedCount}
                    onChange={(e) => setRequestedCount(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="auto">Auto (match document / 5–10)</option>
                    <option value="5">5 questions</option>
                    <option value="8">8 questions</option>
                    <option value="12">12 questions</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!selectedFile || scanning}
                  onClick={handleScanDocument}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  {scanning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Scanning Document...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Scan &amp; Generate Questions</span>
                    </>
                  )}
                </button>
              </div>

              {scanSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>{scanSuccess}</span>
                </div>
              )}
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Quiz Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="quiz-title"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Quiz Title
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Cellular Respiration & ATP Synthesis"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label
                  htmlFor="quiz-subject"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Subject
                </label>
                <select
                  id="quiz-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as QuizSubject)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                >
                  {SUBJECT_LIST.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quiz-time"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Time Limit (minutes)
                </label>
                <input
                  id="quiz-time"
                  type="number"
                  min={1}
                  max={120}
                  value={timeLimitMinutes}
                  onChange={(e) =>
                    setTimeLimitMinutes(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="quiz-description"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="quiz-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Summarize the topics covered and what learners should know."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>
          </section>

          {/* Multiple-choice questions */}
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Multiple-Choice Questions ({questions.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setQuestions((prev) => [...prev, createEmptyQuestion()])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Question</span>
              </button>
            </div>

            {questions.map((question, qIndex) => (
              <section
                key={qIndex}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                    Question {String(qIndex + 1).padStart(2, '0')}
                  </span>

                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <span>Points:</span>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        step={5}
                        value={question.points}
                        onChange={(e) =>
                          updateQuestion(qIndex, {
                            points: Math.max(5, Math.min(100, Number(e.target.value) || 20)),
                          })
                        }
                        className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={qIndex === 0}
                      onClick={() => moveQuestion(qIndex, -1)}
                      aria-label={`Move question ${qIndex + 1} up`}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={qIndex === questions.length - 1}
                      onClick={() => moveQuestion(qIndex, 1)}
                      aria-label={`Move question ${qIndex + 1} down`}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={questions.length <= 1}
                      onClick={() => removeQuestion(qIndex)}
                      aria-label={`Remove question ${qIndex + 1}`}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`q-prompt-${qIndex}`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Question Prompt
                  </label>
                  <textarea
                    id={`q-prompt-${qIndex}`}
                    rows={2}
                    required
                    value={question.prompt}
                    onChange={(e) =>
                      updateQuestion(qIndex, { prompt: e.target.value })
                    }
                    placeholder="Write a clear question stem..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Answer Options (select the correct answer)
                    </span>
                    {question.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() => addOption(qIndex)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        + Add Option
                      </button>
                    )}
                  </div>

                  {question.options.map((opt, optIndex) => {
                    const isCorrect = question.correctIndex === optIndex;
                    const letter = String.fromCharCode(65 + optIndex);

                    return (
                      <div key={optIndex} className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIndex, { correctIndex: optIndex })
                          }
                          aria-pressed={isCorrect}
                          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                            isCorrect
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span className="font-mono">{letter}</span>
                          {isCorrect && (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              <span>Correct</span>
                            </>
                          )}
                        </button>

                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) =>
                            updateOption(qIndex, optIndex, e.target.value)
                          }
                          placeholder={`Option ${letter}`}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />

                        {question.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeOption(qIndex, optIndex)}
                            aria-label={`Remove option ${letter}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor={`q-exp-${qIndex}`}
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Explanation (shown after automatic grading)
                  </label>
                  <input
                    id={`q-exp-${qIndex}`}
                    type="text"
                    value={question.explanation}
                    onChange={(e) =>
                      updateQuestion(qIndex, { explanation: e.target.value })
                    }
                    placeholder="Optional rationale explaining why the correct answer is right..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </section>
            ))}

            <button
              type="button"
              onClick={() =>
                setQuestions((prev) => [...prev, createEmptyQuestion()])
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white py-4 text-sm font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-600 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Another Multiple-Choice Question</span>
            </button>
          </div>
        </div>

        {/* Right sticky blueprint summary */}
        <aside className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:sticky lg:top-24 lg:col-span-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Quiz Blueprint
          </h2>

          <dl className="space-y-3 border-y border-slate-100 py-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Subject</dt>
              <dd className="font-semibold text-slate-900">{subject}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Questions</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {questions.length}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Total Points</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {totalPoints} pts
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Time Limit</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {timeLimitMinutes} min
              </dd>
            </div>
          </dl>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Visibility Status
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPublished(true)}
                className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                  published
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Published
              </button>
              <button
                type="button"
                onClick={() => setPublished(false)}
                className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                  !published
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Private Draft
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              {published
                ? 'Published quizzes appear in the catalog and record attempts on leaderboards.'
                : 'Private drafts are visible only to you until published.'}
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
