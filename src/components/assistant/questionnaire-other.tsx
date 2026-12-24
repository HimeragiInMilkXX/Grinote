"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { QuestionnaireChoice, QuestionnaireChoiceDescription } from "@/components/ui/questionnaire"

/** Value of the explicit "other" choice. It is never sent as an answer: the typed text replaces it. */
export const OTHER_VALUE = "__other__"
export const OTHER_LABEL = "その他（自由入力）"
export const OTHER_EMPTY_ERROR = "回答を入力してください"

/**
 * State for questionnaires with a choice that needs typed text ("その他", "修正を依頼").
 *
 * The text box is a plain input that only exists while its choice is selected, so typing can never
 * silently change the selected answer. While that choice is selected and the text is empty the item
 * can't be left: Next, Submit, Enter and Ctrl+Enter are all blocked and the item shows an error.
 * `initialItem` is the first item's name; `textValues` are the choice values that need text (default: only `OTHER_VALUE`).
 */
export function useTextChoices( initialItem: string, textValues: readonly string[] = [ OTHER_VALUE ] ) {

  const [ item, setItem ] = useState<string>( initialItem )
  const [ selected, setSelected ] = useState<Record<string, string>>( {} )
  const [ texts, setTexts ] = useState<Record<string, string>>( {} )
  const [ attempted, setAttempted ] = useState<Record<string, boolean>>( {} )

  const textKey = textValues.join( "\u0000" )

  /** The item's choice needs text and none is typed yet. */
  const blocked = useCallback( ( name: string ) => {

    const value = selected[ name ]
    return value !== undefined && textKey.split( "\u0000" ).includes( value ) && !( texts[ name ] ?? "" ).trim()

  }, [ selected, texts, textKey ] )

  const invalid = ( name: string ) => !!attempted[ name ] && blocked( name )

  /** Marks the item as tried so the error shows. Returns true when it was blocked. */
  const guard = useCallback( ( name: string | undefined ) => {

    if( !name || !blocked( name ) ) return false
    setAttempted( prev => ( { ...prev, [ name ]: true } ) )
    return true

  }, [ blocked ] )

  /** The answer for an item: the typed text for a text choice, else the form value. */
  const resolve = ( name: string, formValue: unknown ) => {

    const value = String( formValue ?? "" )
    return textKey.split( "\u0000" ).includes( value ) ? ( texts[ name ] ?? "" ).trim() : value

  }

  const setText = ( name: string, text: string ) => {

    setTexts( prev => ( { ...prev, [ name ]: text } ) )
    if( text.trim() ) setAttempted( prev => ( { ...prev, [ name ]: false } ) )

  }

  const formProps = {

    // follows the radio the user picks (the inputs are named after their item)
    onChange: ( event: React.ChangeEvent<HTMLFormElement> ) => {

      const target = event.target
      if( target instanceof HTMLInputElement && target.type === "radio" ) {
        setSelected( prev => ( { ...prev, [ target.name ]: target.value } ) )
        setAttempted( prev => ( { ...prev, [ target.name ]: false } ) )
      }

    },

    // Enter on a radio and Ctrl/Cmd+Enter would move on: stop that while the text is missing
    onKeyDown: ( event: React.KeyboardEvent<HTMLFormElement> ) => {

      if( event.key !== "Enter" || event.nativeEvent.isComposing ) return
      const onRadio = event.target instanceof HTMLInputElement && event.target.type === "radio"
      if( !onRadio && !event.metaKey && !event.ctrlKey ) return
      if( guard( item ) ) event.preventDefault()

    },

  }

  return { item, setItem, selected, texts, setText, blocked, invalid, guard, resolve, formProps }

}

export type TextChoices = ReturnType<typeof useTextChoices>

/** A choice that needs typed text. Its text box shows only while this choice is selected. */
export function TextChoice( {
  answers, name, value = OTHER_VALUE, label = OTHER_LABEL, description, placeholder = "回答を入力…",
}: {
  answers: TextChoices
  /** The questionnaire item this choice belongs to. */
  name: string
  value?: string
  label?: string
  description?: string
  placeholder?: string
} ) {

  const open = answers.selected[ name ] === value
  const inputRef = useRef<HTMLInputElement>( null )

  useEffect( () => {

    if( open ) inputRef.current?.focus()

  }, [ open ] )

  return (
    <>
      <QuestionnaireChoice
        value={value}
        className="min-h-0 rounded-none border-0 bg-selected px-2.5 py-2 text-[13px] leading-5 text-white hover:bg-field/45 data-checked:bg-field data-checked:text-white"
      >
        <span className="font-medium">{label}</span>
        { description && <QuestionnaireChoiceDescription className="text-white/75">{description}</QuestionnaireChoiceDescription> }
      </QuestionnaireChoice>

      { open && (
        <Input
          ref={inputRef}
          value={answers.texts[ name ] ?? ""}
          onChange={ event => answers.setText( name, event.target.value ) }
          onKeyDown={ event => {

            if( event.key !== "Enter" || event.nativeEvent.isComposing ) return
            event.preventDefault()
            // same as pressing the visible 次へ / 送信 button, so every check runs
            event.currentTarget.form
              ?.querySelector<HTMLButtonElement>( "[data-slot=questionnaire-next][data-visible], [data-slot=questionnaire-submit][data-visible]" )
              ?.click()

          } }
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={answers.invalid( name ) || undefined}
          autoComplete="off"
          className="h-9 rounded-none border-0 bg-selected px-2.5 text-[13px] text-white placeholder:text-white/60 dark:bg-selected"
        />
      ) }
    </>
  )

}
