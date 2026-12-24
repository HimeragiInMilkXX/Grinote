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
import {
  STICKY_CARD_WRAP,
  TOOL_BTN_PRIMARY,
  TOOL_BTN_SECONDARY,
  TOOL_CARD,
  TOOL_CARD_MUTED,
  TOOL_CARD_TITLE,
} from "./card-styles"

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
    <div className={STICKY_CARD_WRAP}>
      <div className={TOOL_CARD}>
        {questions.length === 0 ? (
          <div className="shimmer flex items-center gap-2 py-2 text-[13px] text-white/75">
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
      className="gap-3"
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
      {questions.length > 1 && <QuestionnaireProgress className="-mb-1 text-white/65" />}
      {questions.map((question, index) => {
        const name = `q${index}`
        return (
          <QuestionnaireItem key={index} name={name} required invalid={answers.invalid(name)} className="gap-2.5">
            <div className="flex flex-col gap-1">
              <QuestionnaireTitle className={`${TOOL_CARD_TITLE} mb-0!`}>
                {stripTrailingPeriods(question.question)}
              </QuestionnaireTitle>
              <p className={TOOL_CARD_MUTED}>選択肢か自由入力で回答してください</p>
            </div>
            <QuestionnaireChoices className="gap-2">
              {question.choices.map((choice) => (
                <QuestionnaireChoice
                  key={choice}
                  value={choice}
                  className="min-h-0 rounded-none border-0 bg-selected px-2.5 py-2 text-[13px] leading-5 text-white hover:bg-field/45 data-checked:bg-field data-checked:text-white"
                >
                  {choice}
                </QuestionnaireChoice>
              ))}
              <TextChoice answers={answers} name={name} />
            </QuestionnaireChoices>
            <QuestionnaireError className="mt-0 text-xs text-destructive">
              {answers.invalid(name) ? OTHER_EMPTY_ERROR : undefined}
            </QuestionnaireError>
          </QuestionnaireItem>
        )
      })}
      <QuestionnaireActions className="min-h-0">
        <QuestionnairePrevious className={`${TOOL_BTN_SECONDARY} rounded-none border-0`} />
        <QuestionnaireNext
          className={`${TOOL_BTN_PRIMARY} rounded-none border-0`}
          onClick={(event) => { if (answers.guard(answers.item)) event.preventDefault() }}
        />
        <QuestionnaireSubmit className={`${TOOL_BTN_PRIMARY} rounded-none border-0`}>回答する</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  )
}
