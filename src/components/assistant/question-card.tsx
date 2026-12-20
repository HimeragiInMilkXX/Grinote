"use client"

import { type AskUserToolPart } from "@/tools"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { stripTrailingPeriods } from "@/lib/text/trailing-period"
import { OTHER_EMPTY_ERROR, OTHER_VALUE, TextChoice, useTextChoices } from "./questionnaire-other"

export function QuestionCard({
  part,
  onAnswer,
}: {
  part: AskUserToolPart
  onAnswer: (
    toolCallId: string,
    answers: { question: string; answer: string }[]
  ) => void
}) {
  const questions = part.state === "input-available" ? part.input.questions : []

  return (
    <div className="sticky bottom-2 isolate z-50 mx-auto w-full max-w-2xl px-6 pt-2">
      <div className="w-full rounded-3xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
        {questions.length === 0 ? (
          <div className="flex shimmer items-center gap-2 py-2 text-muted-foreground">
            質問を準備中…
          </div>
        ) : (
          <QuestionForm
            key={part.toolCallId}
            questions={questions}
            onSubmit={(answers) => onAnswer(part.toolCallId, answers)}
          />
        )}
      </div>
    </div>
  )
}

function QuestionForm({
  questions,
  onSubmit,
}: {
  questions: { question: string; choices: string[] }[]
  onSubmit: (answers: { question: string; answer: string }[]) => void
}) {
  const answers = useTextChoices("q0")

  return (
    <Questionnaire
      item={answers.item}
      onItemChange={answers.setItem}
      items={questions.map((question, index) => ({
        choices: [...question.choices, OTHER_VALUE].map((choice) => ({ value: choice })),
        name: `q${index}`,
        required: true,
      }))}
      onChange={answers.formProps.onChange}
      onKeyDown={answers.formProps.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault()

        // "その他" selected without text: go back to that question
        const blockedIndex = questions.findIndex((_, index) => answers.blocked(`q${index}`))
        if (blockedIndex >= 0) {
          answers.setItem(`q${blockedIndex}`)
          answers.guard(`q${blockedIndex}`)
          return
        }

        const formData = new FormData(event.currentTarget)
        onSubmit(
          questions.map((question, index) => ({
            question: question.question,
            answer: answers.resolve(`q${index}`, formData.get(`q${index}`)),
          }))
        )
      }}
    >
      {questions.length > 1 && <QuestionnaireProgress className="-mb-4" />}
      {questions.map((question, index) => {
        const name = `q${index}`
        return (
          <QuestionnaireItem key={index} name={name} required invalid={answers.invalid(name)}>
            <QuestionnaireTitle>{stripTrailingPeriods(question.question)}</QuestionnaireTitle>
            <QuestionnaireChoices>
              {question.choices.map((choice) => (
                <QuestionnaireChoice key={choice} value={choice}>
                  {choice}
                </QuestionnaireChoice>
              ))}
              <TextChoice answers={answers} name={name} />
            </QuestionnaireChoices>
            <QuestionnaireError>
              {answers.invalid(name) ? OTHER_EMPTY_ERROR : undefined}
            </QuestionnaireError>
          </QuestionnaireItem>
        )
      })}
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireNext onClick={(event) => { if (answers.guard(answers.item)) event.preventDefault() }} />
        <QuestionnaireSubmit>回答する</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  )
}
