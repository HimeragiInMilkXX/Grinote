"use client"

import { type ProposeGoalTreeToolPart } from "@/tools"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireChoiceDescription,
  QuestionnaireError,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { Checkbox } from "@/components/ui/checkbox"
import { DiffCountBadges } from "@/components/flow/generated/change-format"
import { countOps, withoutOpsFor } from "@/lib/tree/tree-changes"
import { useState } from "react"
import { TextChoice, useTextChoices } from "./questionnaire-other"

/** Choice that asks the model to redo the proposal; needs typed text. */
const REVISE_VALUE = "revise"

const ACTION_LABELS: Record<string, string> = {
  update: "内容の変更",
  move: "移動",
  delete: "削除",
  "add child": "子タスクの追加",
  "remove child": "子タスクの移動",
}

export function ProposalQuestionCard({
  part, onAccept, onReject, onRequestChanges
}: {
  part: ProposeGoalTreeToolPart
  /** Receives the ids of protected (progressed loop) nodes the user allowed. */
  onAccept: ( allowedProtectedIds: string[] ) => void,
  onReject: () => void,
  onRequestChanges: ( request: string ) => void,
}) {

  const output = part.state === "output-available" ? part.output : undefined
  const protectedNodes = output?.protectedNodes ?? []
  const warnings = output?.warnings ?? []

  const [ allowedIds, setAllowedIds ] = useState<string[]>([])
  const [ notice, setNotice ] = useState<string | null>(null)

  const deniedIds = protectedNodes.map( p => p.id ).filter( id => !allowedIds.includes( id ) )
  const remainingOps = output?.ops ? countOps( withoutOpsFor( output.ops, deniedIds ) ) : 0

  // "修正を依頼" needs typed text (never silently turned into a different answer)
  const answers = useTextChoices("review", [ REVISE_VALUE ])

  const items = [
    {
      name: "review",
      required: true,
      choices: [ { value: "preview" }, { value: REVISE_VALUE }, { value: "reject" } ],
    },
  ]

  return (
    <div className="sticky bottom-2 isolate z-50 mx-auto w-full max-w-2xl px-6 pt-2">
      <div className="w-full rounded-3xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">

          { output?.diff && (
            <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
              <span className="text-xs font-medium">変更内容</span>
              <DiffCountBadges diff={output.diff}/>
            </div>
          ) }

          { protectedNodes.length > 0 && (
            <div className="mb-3 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900">
              <p className="text-xs font-medium">進捗のある繰り返しタスクが含まれています。許可したものだけ変更されます。</p>
              { protectedNodes.map( p => (
                <label key={p.id} className="flex cursor-pointer items-start gap-2 text-xs">
                  <Checkbox
                    className="mt-0.5"
                    checked={allowedIds.includes( p.id )}
                    onCheckedChange={checked => setAllowedIds( prev => checked ? [ ...prev, p.id ] : prev.filter( id => id !== p.id ) )}
                  />
                  <span>
                    「{p.task_name}」（{p.repetitions_completed}/{p.repetitions_required} 回完了）の
                    { p.actions.map( a => ACTION_LABELS[a] ?? a ).join( "・" ) }を許可
                  </span>
                </label>
              ) ) }
            </div>
          ) }

          { warnings.length > 0 && (
            <ul className="mb-3 list-disc rounded-xl bg-red-50 py-2 pr-3 pl-7 text-xs text-red-800">
              { warnings.map( w => <li key={w}>{w}</li> ) }
            </ul>
          ) }

          { notice && <p className="mb-2 px-1 text-xs text-red-600">{notice}</p> }

          <Questionnaire
            item={answers.item}
            onItemChange={answers.setItem}
            items={items}
            onChange={answers.formProps.onChange}
            onKeyDown={answers.formProps.onKeyDown}
            onSubmit={(event) => {

              event.preventDefault()

              if( answers.guard( "review" ) ) return

              const formData = new FormData(event.currentTarget);
              const choice = String(formData.get("review") ?? "").trim();

              if( choice === "preview" ) {
                if( remainingOps === 0 ) {
                  setNotice( "許可されていない変更を除くと、適用できる変更がありません。許可するか、修正を依頼してください。" )
                  return
                }
                setNotice( null )
                onAccept( allowedIds );
              } else if( choice === REVISE_VALUE ) {
                onRequestChanges( answers.resolve( "review", choice ) );
              } else if( choice === "reject" ) {
                onReject()
              }

            }}
          >
            <QuestionnaireItem name="review" required invalid={answers.invalid("review")}>
              <QuestionnaireTitle>この変更案でよろしいですか？</QuestionnaireTitle>
              <QuestionnaireChoices>
                <QuestionnaireChoice value="preview">
                  <span className="font-medium">プレビューして確認</span>
                  <QuestionnaireChoiceDescription>
                    ツリー編集画面で変更をプレビューし、確認してから保存します（保存するまで反映されません）
                  </QuestionnaireChoiceDescription>
                </QuestionnaireChoice>
                <TextChoice
                  answers={answers}
                  name="review"
                  value={REVISE_VALUE}
                  label="修正を依頼"
                  description="修正してほしい内容を入力して、案を作り直してもらいます"
                  placeholder="修正してほしい内容を入力..."
                />
                <QuestionnaireChoice value="reject">
                  <span className="font-medium">却下</span>
                  <QuestionnaireChoiceDescription>変更を破棄する</QuestionnaireChoiceDescription>
                </QuestionnaireChoice>
              </QuestionnaireChoices>
              <QuestionnaireError>
                { answers.invalid("review") ? "修正内容を入力してください" : undefined }
              </QuestionnaireError>
            </QuestionnaireItem>
            <QuestionnaireActions>
              <QuestionnaireSubmit>決定</QuestionnaireSubmit>
            </QuestionnaireActions>
          </Questionnaire>
      </div>
    </div>
  )
}
